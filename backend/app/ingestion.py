"""Ingestion helpers for public git repositories and local project folders."""

from __future__ import annotations

import ipaddress
import os
import re
import shutil
import socket
import stat
import subprocess
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

from ..core.engine.validation import SKIP_DIRS, ValidationError, validate_project_path

GIT_CLONE_TIMEOUT_SECONDS = 90
MAX_REPO_BYTES = 200 * 1024 * 1024  # 200 MB excluding skipped directories

_GH_OWNER_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$")
_REPO_SEGMENT_RE = re.compile(r"^[A-Za-z0-9._-]{1,100}$")
_DOMAIN_RE = re.compile(r"^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$")
_CONTROL_OR_SPACE_RE = re.compile(r"[\s\x00-\x1f\x7f]")


@dataclass(frozen=True)
class ParsedGitSource:
    """Validated public git source ready for shallow cloning."""

    clone_url: str
    repo_url: str
    hostname: str
    default_name: str
    branch: str | None = None


def _validate_branch_name(branch: str) -> str:
    if (
        not branch
        or branch.startswith("-")
        or branch.startswith("/")
        or branch.endswith("/")
        or branch.endswith(".lock")
        or ".." in branch
        or "//" in branch
        or _CONTROL_OR_SPACE_RE.search(branch)
        or any(ch in branch for ch in "~^:?*[\\")
    ):
        raise ValueError(f"Invalid branch name: {branch}")
    return branch


def _clean_repo_name(segment: str) -> str:
    slug = segment[:-4] if segment.lower().endswith(".git") else segment
    if not slug or slug in (".", "..") or not _REPO_SEGMENT_RE.match(slug):
        raise ValueError(f"Invalid repository name: {segment}")
    return slug


def parse_git_source(raw: str) -> ParsedGitSource:
    """Parse a public HTTPS git URL, host/owner/repo, or GitHub user/repo shorthand."""
    value = (raw or "").strip()
    if not value:
        raise ValueError("Enter a public git repository URL or owner/repo.")
    if value.startswith("-"):
        raise ValueError("Repository URL cannot start with '-'.")
    if _CONTROL_OR_SPACE_RE.search(value):
        raise ValueError("Repository URL cannot contain spaces or control characters.")

    # Shorthand: GitHub "owner/repo" (GitHub usernames never contain dots).
    if "://" not in value:
        trimmed = value.strip("/")
        parts = trimmed.split("/")
        if len(parts) == 2 and _GH_OWNER_RE.match(parts[0]) and _REPO_SEGMENT_RE.match(parts[1]):
            owner = parts[0]
            repo_slug = _clean_repo_name(parts[1])
            return ParsedGitSource(
                clone_url=f"https://github.com/{owner}/{repo_slug}.git",
                repo_url=f"https://github.com/{owner}/{repo_slug}",
                hostname="github.com",
                default_name=repo_slug,
            )

        # Missing scheme on a domain URL, e.g. "github.com/owner/repo"
        if len(parts) >= 3 and _DOMAIN_RE.match(parts[0]):
            value = f"https://{trimmed}"
        else:
            raise ValueError(
                "Enter a public HTTPS git URL (e.g. https://github.com/user/repo) "
                "or GitHub shorthand (e.g. user/repo)."
            )

    parsed = urlparse(value)
    if parsed.scheme.lower() != "https":
        raise ValueError("Only public HTTPS git URLs or owner/repo shorthand are supported.")
    if parsed.username is not None or parsed.password is not None:
        raise ValueError("Repository URL must not include embedded credentials.")
    if parsed.query:
        raise ValueError("Repository URL must not include query parameters.")
    if not parsed.hostname:
        raise ValueError("Repository URL is missing a hostname.")

    hostname = parsed.hostname.lower()
    netloc = parsed.netloc
    path = parsed.path.strip("/")
    if not path:
        raise ValueError("Repository URL is missing a repository path.")

    segments = path.split("/")
    if len(segments) < 2:
        raise ValueError("Repository URL must include an owner and repository name.")
    if any(not seg or seg in (".", "..") for seg in segments):
        raise ValueError("Repository URL contains an invalid path segment.")

    # Support GitHub web links to a branch: https://github.com/owner/repo/tree/<branch>
    if hostname == "github.com" and len(segments) >= 4 and segments[2] == "tree":
        owner = segments[0]
        if not _GH_OWNER_RE.match(owner):
            raise ValueError(f"Invalid GitHub owner name: {owner}")
        repo_slug = _clean_repo_name(segments[1])
        branch = _validate_branch_name("/".join(segments[3:]))
        return ParsedGitSource(
            clone_url=f"https://github.com/{owner}/{repo_slug}.git",
            repo_url=f"https://github.com/{owner}/{repo_slug}",
            hostname=hostname,
            default_name=repo_slug,
            branch=branch,
        )

    repo_slug = _clean_repo_name(segments[-1])
    base_segments = segments[:-1] + [repo_slug]
    repo_path = "/".join(base_segments)
    clone_path = path

    return ParsedGitSource(
        clone_url=f"https://{netloc}/{clone_path}",
        repo_url=f"https://{netloc}/{repo_path}",
        hostname=hostname,
        default_name=repo_slug,
    )


def ensure_public_host(hostname: str) -> None:
    """Reject localhost, private, loopback, link-local, and reserved addresses."""
    host = hostname.strip().lower().rstrip(".")
    if not host or host == "localhost" or host.endswith(".localhost"):
        raise ValueError("Private or local repository hosts are not allowed.")

    addresses: list[str] = []
    try:
        ipaddress.ip_address(host)
        addresses.append(host)
    except ValueError:
        try:
            infos = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
        except socket.gaierror as err:
            raise ValueError(f"Could not resolve repository host '{host}'.") from err
        for info in infos:
            sockaddr = info[4]
            if sockaddr:
                addresses.append(str(sockaddr[0]))

    if not addresses:
        raise ValueError(f"Could not resolve repository host '{host}'.")

    for raw_addr in addresses:
        # Strip IPv6 zone ID if present (e.g. fe80::1%eth0)
        clean_addr = raw_addr.split("%", 1)[0]
        ip = ipaddress.ip_address(clean_addr)
        if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
            ip = ip.ipv4_mapped
        if not ip.is_global:
            raise ValueError("Private or local repository hosts are not allowed.")


def remove_tree_force(path: str) -> None:
    """Delete a directory tree including read-only .git pack files on Windows."""

    def _make_writable(func, target, _exc):
        try:
            os.chmod(target, stat.S_IWRITE | stat.S_IREAD)
            func(target)
        except OSError:
            pass

    if not os.path.exists(path):
        return
    try:
        shutil.rmtree(path, onexc=_make_writable)
    except TypeError:
        # Python < 3.12 compatibility
        shutil.rmtree(path, onerror=_make_writable)


def read_git_commit_hash(repo_dir: str) -> str | None:
    """Return HEAD commit SHA if repo_dir is a git checkout and git is available."""
    git_bin = shutil.which("git")
    if not git_bin or not os.path.exists(os.path.join(repo_dir, ".git")):
        return None
    try:
        proc = subprocess.run(
            [git_bin, "-C", repo_dir, "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if proc.returncode == 0:
        sha = proc.stdout.strip()
        return sha or None
    return None


def clone_public_repo(source: ParsedGitSource, dest_dir: str) -> str | None:
    """Shallow-clone a public HTTPS git repository into dest_dir and return HEAD SHA."""
    git_bin = shutil.which("git")
    if not git_bin:
        raise RuntimeError("Git is not installed on the server.")

    cmd = [
        git_bin,
        "-c",
        "protocol.allow=never",
        "-c",
        "protocol.https.allow=always",
        "-c",
        "core.symlinks=false",
        "-c",
        f"core.hooksPath={os.devnull}",
        "clone",
        "--depth",
        "1",
        "--single-branch",
        "--no-tags",
        "--no-recurse-submodules",
    ]
    if source.branch:
        cmd.extend(["--branch", source.branch])
    cmd.extend(["--", source.clone_url, dest_dir])

    env = os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"
    env["GIT_ASKPASS"] = ""

    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=GIT_CLONE_TIMEOUT_SECONDS,
            env=env,
            check=False,
        )
    except subprocess.TimeoutExpired as err:
        raise TimeoutError(
            f"Cloning timed out after {GIT_CLONE_TIMEOUT_SECONDS} seconds."
        ) from err

    if proc.returncode != 0:
        stderr = (proc.stderr or "").strip()
        lower = stderr.lower()
        if (
            "repository not found" in lower
            or "could not read username" in lower
            or "authentication failed" in lower
            or "terminal prompts disabled" in lower
            or "403" in lower
            or "404" in lower
        ):
            raise ValueError(
                "Repository not found or not publicly accessible. "
                "Make sure the URL or owner/repo is correct and public."
            )
        if "remote branch" in lower and "not found" in lower:
            raise ValueError(f"Branch '{source.branch}' was not found in the repository.")
        raise ValueError(
            f"Failed to clone repository: {stderr.splitlines()[-1] if stderr else 'unknown git error'}"
        )

    return read_git_commit_hash(dest_dir)


def check_directory_size(path: str, max_bytes: int = MAX_REPO_BYTES) -> None:
    """Reject oversized checkouts (excluding skipped directories like .git)."""
    total = 0
    for root, dirs, files in os.walk(path):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for filename in files:
            filepath = os.path.join(root, filename)
            try:
                total += os.path.getsize(filepath)
            except OSError:
                continue
            if total > max_bytes:
                limit_mb = max_bytes // (1024 * 1024)
                raise ValidationError(
                    f"Repository exceeds the {limit_mb} MB analysis size limit."
                )


def resolve_local_folder(raw_path: str) -> tuple[str, str]:
    """Normalize and validate a local project directory path."""
    cleaned = (raw_path or "").strip()
    if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in ('"', "'"):
        cleaned = cleaned[1:-1].strip()
    if not cleaned:
        raise ValidationError("Enter a local folder path.")
    expanded = os.path.expanduser(cleaned)
    full_path = validate_project_path(expanded)
    default_name = Path(full_path).name or "local-project"
    return full_path, default_name
