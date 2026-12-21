"""Single import point for the static analysis pipeline in `Main_Algo_draft`."""

import sys
from pathlib import Path

_REPO_ROOT = str(Path(__file__).resolve().parents[3])
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

from Main_Algo_draft import code_mapper  # noqa: E402

__all__ = ["code_mapper"]
