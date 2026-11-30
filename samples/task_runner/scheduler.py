"""Task scheduler (forms a circular import with worker.py)."""

from worker import execute_job


def enqueue_job(name: str, payload: dict) -> str:
    """Queue a job and immediately hand it off to the worker."""
    return execute_job(name, payload)


def get_queue_status() -> str:
    """Return a static queue status string."""
    return "idle"
