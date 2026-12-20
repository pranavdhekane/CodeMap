"""Domain models for the notes CLI sample."""

from dataclasses import dataclass, field


@dataclass
class Note:
    """Markdown note with optional tags."""

    note_id: int
    title: str
    body: str
    tags: list[str] = field(default_factory=list)

    def matches_tag(self, tag: str) -> bool:
        """Return True when the note contains the given tag."""
        return tag.lower() in {existing.lower() for existing in self.tags}


class Notebook:
    """In-memory collection of notes."""

    def __init__(self, name: str) -> None:
        self.name = name
        self._notes: list[Note] = []

    def add(self, title: str, body: str, tags: list[str] | None = None) -> Note:
        """Create and store a new note."""
        note = Note(
            note_id=len(self._notes) + 1,
            title=title,
            body=body,
            tags=list(tags or []),
        )
        self._notes.append(note)
        return note

    def all_notes(self) -> list[Note]:
        """Return all stored notes."""
        return list(self._notes)
