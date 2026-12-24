"""The system's own "choose a folder" window, opened by the local server.

A browser's folder picker adds an "Upload N files to this site?" box that a page cannot change.
In local mode the server runs on the user's machine, so it can open the window itself.
"""

import subprocess
import sys
import threading

_TITLE = "Choose your project folder"
_open = threading.Lock()


class DialogUnavailable(Exception):
    """This machine cannot show a folder window (e.g. no display)."""


class DialogAlreadyOpen(Exception):
    """A folder window is still waiting for an answer."""


def choose_folder() -> str | None:
    """Wait for the user to choose a folder. None when they cancel."""
    if not _open.acquire(blocking=False):
        raise DialogAlreadyOpen
    try:
        return _ask_macos() if sys.platform == "darwin" else _ask_tk()
    finally:
        _open.release()


def _ask_macos() -> str | None:
    # Tk only works on the main thread on macOS, which the server uses.
    script = f'POSIX path of (choose folder with prompt "{_TITLE}")'
    result = subprocess.run(["osascript", "-e", script], capture_output=True, text=True, check=False)
    return result.stdout.strip() or None


def _ask_tk() -> str | None:
    try:
        import tkinter
        from tkinter import filedialog
    except ImportError as err:
        raise DialogUnavailable from err

    if sys.platform == "win32":
        import ctypes

        try:  # Otherwise Windows stretches the window and its text is blurry.
            ctypes.windll.shcore.SetProcessDpiAwareness(1)
        except (AttributeError, OSError):
            pass
    try:
        root = tkinter.Tk()
    except tkinter.TclError as err:
        raise DialogUnavailable from err
    try:
        root.withdraw()
        root.attributes("-topmost", True)  # in front of the browser
        return filedialog.askdirectory(parent=root, title=_TITLE, mustexist=True) or None
    finally:
        root.destroy()
