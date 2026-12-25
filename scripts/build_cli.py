"""Build, check and zip the standalone CLI: dist/codemap-cli-windows.zip.

Used by build_cli.bat and the release workflow. Set APP_VERSION to the release tag. The download is
a zip because installed copies of the app take the first .exe in a release as their own update.
"""

import json
import os
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / "build" / "cli"
sys.path.insert(0, str(ROOT))

from backend.cli.main import VERSION_FILE  # noqa: E402


def _run(*command: str) -> str:
    return subprocess.run(command, cwd=ROOT, check=True, stdout=subprocess.PIPE, encoding="utf-8").stdout


def main() -> None:
    """Package the CLI, run it once, and zip it."""
    if sys.platform != "win32":
        raise SystemExit("PyInstaller cannot cross-compile: run this on Windows.")
    version = os.getenv("APP_VERSION", "").strip() or "dev"
    WORK.mkdir(parents=True, exist_ok=True)
    version_file = WORK / VERSION_FILE
    version_file.write_text(version, encoding="utf-8")

    _run(
        sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", "--onefile", "--console",
        "--name", "codemap-cli",
        "--paths", str(ROOT),
        "--specpath", str(WORK),
        "--workpath", str(WORK / "work"),
        "--distpath", str(WORK),
        "--add-data", f"{version_file}{os.pathsep}.",
        "--exclude-module", "supabase",
        str(ROOT / "scripts" / "run_cli.py"),
    )  # fmt: skip

    exe = WORK / "codemap-cli.exe"
    if _run(str(exe), "--version").strip() != f"codemap-cli {version}":
        raise SystemExit("The packaged CLI reports the wrong version.")
    result = json.loads(_run(str(exe), "analyze", "samples/blog_cycles", "--format", "json"))
    if not any(finding["type"] == "import_cycle" for finding in result["findings"]):
        raise SystemExit("The packaged CLI missed the import cycle in samples/blog_cycles.")

    archive = ROOT / "dist" / "codemap-cli-windows.zip"
    archive.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.write(exe, exe.name)
    print(f"Built {archive.relative_to(ROOT)} ({version})")


if __name__ == "__main__":
    main()
