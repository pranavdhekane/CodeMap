"""Single-process local launcher for CodeMap (source or PyInstaller exe)."""

import os
import socket
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

import uvicorn

HOST = "127.0.0.1"
DEFAULT_PORT = 8000


def _pick_port(preferred: int = DEFAULT_PORT) -> int:
    """Return the preferred loopback port if free, otherwise an OS-assigned port."""
    for port in (preferred, 0):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            try:
                sock.bind((HOST, port))
                return sock.getsockname()[1]
            except OSError:
                continue
    raise RuntimeError("Could not find a free local port.")


def _open_browser_when_ready(url: str) -> None:
    """Open the default browser once the local server responds to /api/health."""
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    deadline = time.monotonic() + 15.0
    while time.monotonic() < deadline:
        try:
            with opener.open(f"{url}/api/health", timeout=0.5) as resp:
                if resp.status == 200:
                    webbrowser.open(url)
                    return
        except OSError:
            time.sleep(0.15)


def main() -> None:
    """Force offline local mode, start the server, and open the browser."""
    os.environ["RUN_LOCAL"] = "true"

    if not getattr(sys, "frozen", False):
        repo_root = str(Path(__file__).resolve().parents[1])
        if repo_root not in sys.path:
            sys.path.insert(0, repo_root)

    # Import after setting RUN_LOCAL so module-level DB init uses SQLite.
    from backend.app.main import app
    # Explicit imports ensure PyInstaller bundles and registers analyzers when frozen.
    from backend.core.analyzers import basic_algo_1, basic_algo_2, basic_algo_3, file_stats  # noqa: F401

    port = _pick_port()
    url = f"http://{HOST}:{port}"

    print(f"CodeMap running at {url} (RUN_LOCAL=true)", flush=True)
    print("Close this window or press Ctrl+C to stop.", flush=True)

    threading.Thread(target=_open_browser_when_ready, args=(url,), daemon=True).start()
    uvicorn.run(
        app,
        host=HOST,
        port=port,
        log_level="info",
        loop="asyncio",
        http="h11",
        ws="none",
        lifespan="on",
    )


if __name__ == "__main__":
    main()
