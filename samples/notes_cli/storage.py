"""Serialization helpers for notebooks."""

import json
from models import Note, Notebook


def serialize_notebook(notebook: Notebook) -> str:
    """Serialize all notes in a notebook to JSON."""
    payload = [
        {
            "id": note.note_id,
            "title": note.title,
            "body": note.body,
            "tags": note.tags,
        }
        for note in notebook.all_notes()
    ]
    return json.dumps(payload, indent=2)


def load_notes(raw_json: str) -> list[Note]:
    """Load note instances from a JSON string."""
    entries = json.loads(raw_json)
    return [
        Note(
            note_id=entry["id"],
            title=entry["title"],
            body=entry["body"],
            tags=entry.get("tags", []),
        )
        for entry in entries
    ]
