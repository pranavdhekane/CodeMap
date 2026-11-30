"""Entry point for the Task Runner sample project."""

from handlers import dispatch_task
from scheduler import enqueue_job
from storage import TaskStore


def main() -> list[str]:
    """Run a small batch of sample tasks and return their statuses."""
    store = TaskStore()
    enqueue_job("sync-users", {"batch": 1})
    results = [
        dispatch_task("email", {"to": "dev@example.com", "priority": "high"}, store),
        dispatch_task("cleanup", {"days": 30}, store),
    ]
    return results


if __name__ == "__main__":
    print(main())
