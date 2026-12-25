"""Launcher for the CodeMap CLI (source or PyInstaller exe)."""

import sys
from pathlib import Path

if not getattr(sys, "frozen", False):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.cli.main import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
