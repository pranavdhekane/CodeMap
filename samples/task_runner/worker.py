"""Task worker (forms a circular import with scheduler.py)."""

import scheduler


def execute_job(name: str, payload: dict) -> str:
    """Execute a job and inspect the current queue status."""
    status = scheduler.get_queue_status()
    return f"ran:{name}:{len(payload)}:{status}"
