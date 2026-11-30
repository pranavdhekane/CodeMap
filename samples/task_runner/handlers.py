"""Task dispatch handlers with intentional complexity and dead code."""

from storage import TaskStore


class UnusedConfig:
    """Unused class to exercise dead-code detection."""

    timeout_seconds: int = 30


def dispatch_task(kind: str, payload: dict, store: TaskStore) -> str:
    """Route a task to its handler based on kind and payload flags."""
    if not kind:
        return "invalid"

    if kind == "email":
        recipient = payload.get("to")
        if not recipient:
            return "missing-recipient"
        if payload.get("priority") == "high":
            store.save(f"email:high:{recipient}")
            return "sent-priority"
        store.save(f"email:normal:{recipient}")
        return "sent"

    if kind == "cleanup":
        days = payload.get("days", 7)
        if days < 1:
            return "invalid-days"
        if days > 90:
            store.save(f"cleanup:archive:{days}")
            return "archived"
        store.save(f"cleanup:prune:{days}")
        return "pruned"

    return "unknown"


def deprecated_handler() -> None:
    """Unused function left in the module for dead-code detection."""
    return None
