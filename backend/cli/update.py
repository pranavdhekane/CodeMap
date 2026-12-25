"""`codemap-cli update`: the only command that uses the internet.

Reads the project's public GitHub releases and swaps the exe for the newest one. Nothing about the
user or the analyzed code is sent.
"""

from __future__ import annotations

import hashlib
import io
import json
import ssl
import sys
import urllib.request
import zipfile
from pathlib import Path

import certifi

RELEASES_API = "https://api.github.com/repos/pranavdhekane/CodeMap/releases?per_page=15"
DOWNLOAD_PREFIX = "https://github.com/pranavdhekane/CodeMap/releases/download/"
ASSET_NAME = "codemap-cli-windows.zip"
EXE_NAME = "codemap-cli.exe"
MAX_BYTES = 200 * 1024 * 1024
TIMEOUT_SECONDS = 60


class UpdateError(Exception):
    """The update could not be done; the installed version is unchanged."""


def _download(url: str) -> bytes:
    context = ssl.create_default_context()  # also trusts the certificates installed in Windows
    context.load_verify_locations(cafile=certifi.where())
    request = urllib.request.Request(url, headers={"User-Agent": "codemap-cli"})
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS, context=context) as response:
        content = response.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise UpdateError("The download is larger than expected.")
    return content


def _latest_release() -> tuple[str, dict]:
    """(tag, asset) of the newest stable release that includes the CLI."""
    for release in json.loads(_download(RELEASES_API)):
        if release["draft"] or release["prerelease"]:
            continue
        for asset in release["assets"]:
            if asset["name"] == ASSET_NAME:
                return release["tag_name"], asset
    raise UpdateError("No release includes the CLI yet.")


def _fetch_exe(asset: dict) -> bytes:
    url = asset["browser_download_url"]
    if not url.startswith(DOWNLOAD_PREFIX):
        raise UpdateError("The release points to an unexpected download address.")
    content = _download(url)
    digest = asset.get("digest") or ""
    if digest.startswith("sha256:") and hashlib.sha256(content).hexdigest() != digest[len("sha256:") :]:
        raise UpdateError("The download is damaged (checksum mismatch). Try again.")
    with zipfile.ZipFile(io.BytesIO(content)) as zf:
        return zf.read(EXE_NAME)


def _old_copy(exe: Path) -> Path:
    return exe.with_name(exe.name + ".old")


def replace_exe(exe: Path, content: bytes) -> None:
    """Windows cannot overwrite a running exe but can rename it, so move it aside first."""
    new = exe.with_name(exe.name + ".new")
    old = _old_copy(exe)
    try:
        new.write_bytes(content)
        exe.replace(old)
        try:
            new.replace(exe)
        except OSError:
            old.replace(exe)
            raise
    finally:
        new.unlink(missing_ok=True)


def remove_old_copy() -> None:
    """Delete the version left behind by an earlier update, once it no longer runs."""
    if getattr(sys, "frozen", False):
        try:
            _old_copy(Path(sys.executable)).unlink(missing_ok=True)
        except OSError:
            pass  # still running or not writable; the next start tries again


def update(current: str) -> str:
    """Install the newest release over this exe. Returns the message to show."""
    if not getattr(sys, "frozen", False):
        raise UpdateError("Running from source: update with `git pull` instead.")
    try:
        tag, asset = _latest_release()
        if tag == current:
            return f"codemap-cli {current} is up to date."
        replace_exe(Path(sys.executable), _fetch_exe(asset))
    except (OSError, ValueError, KeyError, zipfile.BadZipFile) as error:
        raise UpdateError(f"Update failed, still on {current}: {error}") from error
    return f"Updated codemap-cli {current} -> {tag}."
