"""Entry point for the simple todo script sample."""

from todos import add_todo, list_pending


def main() -> None:
    """Populate a small task list and print pending titles."""
    items = []
    first = add_todo(items, "Read codebase map")
    add_todo(items, "Write unit tests")
    first.mark_done()
    for title in list_pending(items):
        print(f"- {title}")


if __name__ == "__main__":
    main()
