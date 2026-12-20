"""Simple task helpers for the todo script sample."""

import json
from dataclasses import dataclass, field


@dataclass
class TodoItem:
    """Single task entry."""

    title: str
    done: bool = False
    tags: list[str] = field(default_factory=list)

    def mark_done(self) -> None:
        """Mark this task as completed."""
        self.done = True


def add_todo(items: list[TodoItem], title: str) -> TodoItem:
    """Create and append a new todo item."""
    item = TodoItem(title=title.strip())
    items.append(item)
    return item


def list_pending(items: list[TodoItem]) -> list[str]:
    """Return titles of incomplete items."""
    return [item.title for item in items if not item.done]


def clear_completed(items: list[TodoItem]) -> list[TodoItem]:
    """Unused helper left to verify dead-code detection."""
    return [item for item in items if not item.done]
