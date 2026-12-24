"""Ingestion helpers for public repository HTTPS archives and local project folders."""

from __future__ import annotations

import ipaddress
import ntpath
import os
import re
import socket
import ssl
import stat
import tempfile
import zipfile
from dataclasses import dataclass
from pathlib import Path, PurePosixPath
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlparse
from urllib.request import HTTPRedirectHandler, HTTPSHandler, Request, build_opener

import certifi

from ..core.engine.validation import MAX_FILES, SKIP_DIRS, ValidationError, validate_project_path

DOWNLOAD_TIMEOUT_SECONDS = 45
MAX_ARCHIVE_BYTES = 50 * 1024 * 1024  # 50 MB compressed download limit
MAX_REPO_BYTES = 100 * 1024 * 1024  # 100 MB extracted Python source limit
MAX_REDIRECTS = 5
_CHUNK_SIZE = 64 * 1024
_USER_AGENT = "CodeMap/1.0"

SUPPORTED_GIT_HOSTS = ("github.com", "gitlab.com", "bitbucket.org", "codeberg.org")

_GH_OWNER_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$")
_REPO_SEGMENT_RE = re.compile(r"^[A-Za-z0-9._-]{1,100}$")
_DOMAIN_RE = re.compile(r"^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$")
_CONTROL_OR_SPACE_RE = re.compile(r"[\s\x00-\x1f\x7f]")
_COMMIT_SHA_RE = re.compile(r"^[0-9a-fA-F]{40}$")


@dataclass(frozen=True)
class ParsedGitSource:
    """Validated public repository source ready for HTTPS ZIP archive download."""

    archive_url: str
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


def _build_github_source(segments: list[str]) -> ParsedGitSource:
    if len(segments) == 2:
        branch: str | None = None
    elif len(segments) >= 4 and segments[2] == "tree":
        branch = _validate_branch_name("/".join(segments[3:]))
    else:
        raise ValueError(
            "Enter a GitHub repository URL or branch link "
            "(e.g. https://github.com/user/repo or .../tree/main)."
        )

    owner = segments[0]
    if not _GH_OWNER_RE.match(owner):
        raise ValueError(f"Invalid GitHub owner name: {owner}")
    repo_slug = _clean_repo_name(segments[1])
    if branch:
        archive_url = (
            f"https://github.com/{owner}/{repo_slug}/archive/refs/heads/"
            f"{quote(branch, safe='/')}.zip"
        )
    else:
        archive_url = f"https://github.com/{owner}/{repo_slug}/archive/HEAD.zip"

    return ParsedGitSource(
        archive_url=archive_url,
        repo_url=f"https://github.com/{owner}/{repo_slug}",
        hostname="github.com",
        default_name=repo_slug,
        branch=branch,
    )


def _build_gitlab_source(segments: list[str]) -> ParsedGitSource:
    branch: str | None = None
    repo_segments = segments
    if "-" in segments:
        dash_idx = segments.index("-")
        if dash_idx >= 2 and dash_idx + 2 < len(segments) and segments[dash_idx + 1] == "tree":
            repo_segments = segments[:dash_idx]
            branch = _validate_branch_name("/".join(segments[dash_idx + 2 :]))
        else:
            raise ValueError(
                "Enter a GitLab repository URL or branch link "
                "(e.g. https://gitlab.com/group/repo or .../-/tree/main)."
            )

    repo_slug = _clean_repo_name(repo_segments[-1])
    base_segments = repo_segments[:-1] + [repo_slug]
    repo_path = "/".join(base_segments)
    if branch:
        ref_path = quote(branch, safe="/")
        ref_file = quote(branch.replace("/", "-"), safe="")
        archive_url = (
            f"https://gitlab.com/{repo_path}/-/archive/{ref_path}/{repo_slug}-{ref_file}.zip"
        )
    else:
        archive_url = f"https://gitlab.com/{repo_path}/-/archive/HEAD/{repo_slug}-HEAD.zip"

    return ParsedGitSource(
        archive_url=archive_url,
        repo_url=f"https://gitlab.com/{repo_path}",
        hostname="gitlab.com",
        default_name=repo_slug,
        branch=branch,
    )


def _build_bitbucket_source(segments: list[str]) -> ParsedGitSource:
    if len(segments) == 2:
        branch: str | None = None
    elif len(segments) >= 4 and segments[2] == "src":
        branch = _validate_branch_name("/".join(segments[3:]))
    else:
        raise ValueError(
            "Enter a Bitbucket repository URL or branch link "
            "(e.g. https://bitbucket.org/user/repo or .../src/main)."
        )

    owner = segments[0]
    repo_slug = _clean_repo_name(segments[1])
    ref = quote(branch, safe="/") if branch else "HEAD"
    return ParsedGitSource(
        archive_url=f"https://bitbucket.org/{owner}/{repo_slug}/get/{ref}.zip",
        repo_url=f"https://bitbucket.org/{owner}/{repo_slug}",
        hostname="bitbucket.org",
        default_name=repo_slug,
        branch=branch,
    )


def _build_codeberg_source(segments: list[str]) -> ParsedGitSource:
    if len(segments) == 2:
        branch: str | None = None
    elif len(segments) >= 5 and segments[2] == "src" and segments[3] == "branch":
        branch = _validate_branch_name("/".join(segments[4:]))
    else:
        raise ValueError(
            "Enter a Codeberg repository URL or branch link "
            "(e.g. https://codeberg.org/user/repo or .../src/branch/main)."
        )

    owner = segments[0]
    repo_slug = _clean_repo_name(segments[1])
    ref = quote(branch, safe="/") if branch else "HEAD"
    return ParsedGitSource(
        archive_url=f"https://codeberg.org/{owner}/{repo_slug}/archive/{ref}.zip",
        repo_url=f"https://codeberg.org/{owner}/{repo_slug}",
        hostname="codeberg.org",
        default_name=repo_slug,
        branch=branch,
    )


def parse_git_source(raw: str) -> ParsedGitSource:
    """Parse a public GitHub, GitLab, Bitbucket, or Codeberg URL (or GitHub owner/repo)."""
    value = (raw or "").strip()
    if not value:
        raise ValueError("Enter a public repository URL or owner/repo.")
    if value.startswith("-"):
        raise ValueError("Repository URL cannot start with '-'.")
    if _CONTROL_OR_SPACE_RE.search(value):
        raise ValueError("Repository URL cannot contain spaces or control characters.")

    # Shorthand: GitHub "owner/repo" (GitHub usernames never contain dots).
    if "://" not in value:
        trimmed = value.strip("/")
        parts = trimmed.split("/")
        if len(parts) == 2 and _GH_OWNER_RE.match(parts[0]) and _REPO_SEGMENT_RE.match(parts[1]):
            return _build_github_source(parts)

        # Missing scheme on a domain URL, e.g. "github.com/owner/repo"
        if len(parts) >= 3 and _DOMAIN_RE.match(parts[0]):
            value = f"https://{trimmed}"
        else:
            raise ValueError(
                "Enter a public HTTPS repository URL (e.g. https://github.com/user/repo) "
                "or GitHub shorthand (e.g. user/repo)."
            )

    parsed = urlparse(value)
    if parsed.scheme.lower() != "https":
        raise ValueError("Only public HTTPS repository URLs or owner/repo shorthand are supported.")
    if parsed.username is not None or parsed.password is not None:
        raise ValueError("Repository URL must not include embedded credentials.")
    if parsed.query:
        raise ValueError("Repository URL must not include query parameters.")
    if not parsed.hostname:
        raise ValueError("Repository URL is missing a hostname.")

    hostname = parsed.hostname.lower()
    if hostname not in SUPPORTED_GIT_HOSTS:
        raise ValueError(
            "Only public repositories on GitHub, GitLab, Bitbucket, or Codeberg are supported. "
            "For other hosts, upload a ZIP archive or folder instead."
        )

    path = parsed.path.strip("/")
    if not path:
        raise ValueError("Repository URL is missing a repository path.")

    segments = path.split("/")
    if len(segments) < 2:
        raise ValueError("Repository URL must include an owner and repository name.")
    if any(not seg or seg in (".", "..") for seg in segments):
        raise ValueError("Repository URL contains an invalid path segment.")

    if hostname == "github.com":
        return _build_github_source(segments)
    if hostname == "gitlab.com":
        return _build_gitlab_source(segments)
    if hostname == "bitbucket.org":
        return _build_bitbucket_source(segments)
    return _build_codeberg_source(segments)


def build_git_source_for_branch(repo_url: str, branch: str | None = None) -> ParsedGitSource:
    """Build a ParsedGitSource for a stored repository URL and optional branch override."""
    base = parse_git_source(repo_url)
    clean_branch = (branch or "").strip() or None
    if not clean_branch:
        return base

    _validate_branch_name(clean_branch)
    parsed = urlparse(base.repo_url)
    segments = parsed.path.strip("/").split("/")
    branch_parts = clean_branch.split("/")

    if base.hostname == "github.com":
        return _build_github_source([segments[0], segments[1], "tree", *branch_parts])
    if base.hostname == "gitlab.com":
        return _build_gitlab_source([*segments, "-", "tree", *branch_parts])
    if base.hostname == "bitbucket.org":
        return _build_bitbucket_source([segments[0], segments[1], "src", *branch_parts])
    return _build_codeberg_source([segments[0], segments[1], "src", "branch", *branch_parts])


def extract_zip_bytes(content: bytes, dest_dir: str) -> str | None:
    """Safely validate size limits and extract Python files from ZIP archive bytes."""
    if not content:
        raise ValueError("Uploaded archive is empty")
    limit_mb = MAX_ARCHIVE_BYTES // (1024 * 1024)
    if len(content) > MAX_ARCHIVE_BYTES:
        raise ValidationError(
            f"Archive exceeds the {limit_mb} MB upload limit."
        )
    with tempfile.TemporaryDirectory(prefix="codemap_zip_") as tmp_dir:
        zip_path = os.path.join(tmp_dir, "upload.zip")
        with open(zip_path, "wb") as out:
            out.write(content)
        return _extract_python_archive(zip_path, dest_dir)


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


class _SafeHTTPSRedirectHandler(HTTPRedirectHandler):
    """Allow only bounded HTTPS redirects to verified public hosts."""

    def __init__(self, max_redirects: int = MAX_REDIRECTS) -> None:
        self._max_redirects = max_redirects
        self._redirect_count = 0

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        self._redirect_count += 1
        if self._redirect_count > self._max_redirects:
            raise ValueError("Too many redirects while downloading repository archive.")

        parsed = urlparse(newurl)
        if parsed.scheme.lower() != "https" or not parsed.hostname:
            raise ValueError("Repository download redirected to an unsafe URL.")
        if parsed.username is not None or parsed.password is not None:
            raise ValueError("Repository download redirected to a URL with credentials.")

        ensure_public_host(parsed.hostname)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _safe_zip_parts(raw_name: str) -> tuple[str, ...]:
    """Validate and split a ZIP member path, blocking traversal and absolute paths."""
    if (
        not raw_name
        or "\x00" in raw_name
        or "\\" in raw_name
        or raw_name.startswith("/")
        or ntpath.isabs(raw_name)
        or ntpath.splitdrive(raw_name)[0]
    ):
        raise ValueError("Repository archive contains unsafe paths.")

    parts = PurePosixPath(raw_name).parts
    if any(part in ("..", "") or part.startswith("/") for part in parts):
        raise ValueError("Repository archive contains unsafe paths.")
    return parts


def _extract_python_archive(zip_path: str, dest_dir: str) -> str | None:
    """Extract .py/.pyi files outside skipped dirs from zip_path into dest_dir."""
    try:
        zf = zipfile.ZipFile(zip_path, "r")
    except zipfile.BadZipFile as err:
        raise ValueError("Downloaded repository archive is invalid.") from err

    with zf:
        raw_comment = (zf.comment or b"").decode("ascii", errors="ignore").strip()
        commit_hash = raw_comment.lower() if _COMMIT_SHA_RE.match(raw_comment) else None

        file_entries: list[tuple[zipfile.ZipInfo, tuple[str, ...]]] = []
        for info in zf.infolist():
            parts = _safe_zip_parts(info.filename)
            if info.is_dir() or parts[0] == "__MACOSX":
                continue
            if stat.S_ISLNK(info.external_attr >> 16):
                continue
            file_entries.append((info, parts))

        # Strip a shared top-level wrapper folder (e.g. "flask-main/") before SKIP_DIRS checks.
        strip_root = (
            bool(file_entries)
            and all(len(parts) >= 2 for _, parts in file_entries)
            and len({parts[0] for _, parts in file_entries}) == 1
        )

        os.makedirs(dest_dir, exist_ok=True)
        target_base = os.path.abspath(dest_dir)
        py_files = 0
        total_bytes = 0
        limit_mb = MAX_REPO_BYTES // (1024 * 1024)

        for info, parts in file_entries:
            rel_parts = parts[1:] if strip_root else parts
            if not rel_parts or any(seg in SKIP_DIRS for seg in rel_parts):
                continue
            filename = rel_parts[-1].lower()
            if not filename.endswith((".py", ".pyi")):
                continue

            if filename.endswith(".py"):
                py_files += 1
                if py_files > MAX_FILES:
                    raise ValidationError(f"Project has more than {MAX_FILES} Python files")

            dest_path = os.path.abspath(os.path.join(target_base, *rel_parts))
            if not dest_path.startswith(target_base + os.sep):
                raise ValueError("Repository archive contains unsafe paths.")

            os.makedirs(os.path.dirname(dest_path), exist_ok=True)
            with zf.open(info, "r") as src, open(dest_path, "wb") as dst:
                while chunk := src.read(_CHUNK_SIZE):
                    total_bytes += len(chunk)
                    if total_bytes > MAX_REPO_BYTES:
                        raise ValidationError(
                            f"Repository Python files exceed the {limit_mb} MB analysis size limit."
                        )
                    dst.write(chunk)

        if py_files == 0:
            raise ValidationError("Project has no Python files")

        return commit_hash


def download_public_repo_archive(source: ParsedGitSource, dest_dir: str) -> str | None:
    """Download a public repo ZIP archive over HTTPS, extract Python files, and return commit SHA."""
    parsed = urlparse(source.archive_url)
    if parsed.scheme.lower() != "https" or not parsed.hostname:
        raise ValueError("Only HTTPS repository archive URLs are allowed.")
    ensure_public_host(parsed.hostname)

    ssl_context = ssl.create_default_context(cafile=certifi.where())
    opener = build_opener(_SafeHTTPSRedirectHandler(), HTTPSHandler(context=ssl_context))
    request = Request(source.archive_url, headers={"User-Agent": _USER_AGENT}, method="GET")
    limit_mb = MAX_ARCHIVE_BYTES // (1024 * 1024)

    with tempfile.TemporaryDirectory(prefix="codemap_dl_") as dl_dir:
        zip_path = os.path.join(dl_dir, "repo.zip")
        try:
            with opener.open(request, timeout=DOWNLOAD_TIMEOUT_SECONDS) as response:
                content_length = response.headers.get("Content-Length")
                if content_length and content_length.isdigit() and int(content_length) > MAX_ARCHIVE_BYTES:
                    raise ValidationError(
                        f"Repository archive exceeds the {limit_mb} MB download limit."
                    )

                downloaded = 0
                with open(zip_path, "wb") as out:
                    while chunk := response.read(_CHUNK_SIZE):
                        downloaded += len(chunk)
                        if downloaded > MAX_ARCHIVE_BYTES:
                            raise ValidationError(
                                f"Repository archive exceeds the {limit_mb} MB download limit."
                            )
                        out.write(chunk)
        except HTTPError as err:
            if err.code == 429:
                raise ValueError(
                    "Repository host rate limit reached. Try again later or upload a ZIP archive."
                ) from err
            if err.code in (401, 403, 404, 410):
                if source.branch and err.code == 404:
                    raise ValueError(
                        f"Branch '{source.branch}' was not found, or the repository is not publicly accessible."
                    ) from err
                raise ValueError(
                    "Repository not found or not publicly accessible. "
                    "Make sure the URL or owner/repo is correct and public."
                ) from err
            raise ValueError(f"Failed to download repository archive (HTTP {err.code}).") from err
        except (socket.timeout, TimeoutError) as err:
            raise TimeoutError(
                f"Downloading repository timed out after {DOWNLOAD_TIMEOUT_SECONDS} seconds."
            ) from err
        except URLError as err:
            if isinstance(err.reason, (socket.timeout, TimeoutError)):
                raise TimeoutError(
                    f"Downloading repository timed out after {DOWNLOAD_TIMEOUT_SECONDS} seconds."
                ) from err
            raise ValueError(f"Could not download repository archive: {err.reason}") from err

        return _extract_python_archive(zip_path, dest_dir)


def count_python_files(folder: str) -> int:
    """Python files an analysis of this folder would read."""
    total = 0
    for _root, dirs, files in os.walk(folder):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        total += sum(name.endswith((".py", ".pyi")) for name in files)
    return total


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
