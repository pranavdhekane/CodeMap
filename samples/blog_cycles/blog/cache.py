"""Simple cache module with an unused method and import."""

import time


class PageCache:
    """In-memory string cache."""

    def __init__(self) -> None:
        self._data: dict[str, str] = {}

    def put(self, key: str, value: str) -> None:
        """Store a rendered page."""
        self._data[key] = value

    def get(self, key: str) -> str | None:
        """Retrieve a cached page if available."""
        return self._data.get(key)

    def prune_expired(self) -> int:
        """Unused method left for dead-code analysis."""
        return 0
