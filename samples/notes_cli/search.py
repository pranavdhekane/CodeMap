"""Search and filtering utilities for notes."""

import re
from models import Note


def search_by_keyword(notes: list[Note], keyword: str) -> list[Note]:
    """Filter notes matching a case-insensitive keyword."""
    term = keyword.lower()
    return [
        note
        for note in notes
        if term in note.title.lower() or term in note.body.lower()
    ]


def filter_by_tag(notes: list[Note], tag: str) -> list[Note]:
    """Return notes carrying the requested tag."""
    return [note for note in notes if note.matches_tag(tag)]
