"""In-memory storage for executed tasks."""


class TaskStore:
    """Simple in-memory log of processed task records."""

    def __init__(self) -> None:
        self._records: list[str] = []

    def save(self, record: str) -> None:
        """Append a task record to the store."""
        self._records.append(record)

    def count(self) -> int:
        """Return the total number of saved records."""
        return len(self._records)
