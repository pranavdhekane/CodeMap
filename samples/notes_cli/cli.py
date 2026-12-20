"""CLI entry point for the notes sample."""

from models import Notebook
from search import filter_by_tag, search_by_keyword
from storage import serialize_notebook


def export_markdown(notebook: Notebook) -> str:
    """Unused formatter left for dead-code detection."""
    lines = [f"# {notebook.name}"]
    for note in notebook.all_notes():
        lines.append(f"## {note.title}\n{note.body}")
    return "\n\n".join(lines)


def run_demo() -> str:
    """Create sample notes, run filters, and serialize."""
    book = Notebook("Research")
    book.add("AST Notes", "Static parsing avoids execution.", ["python", "ast"])
    book.add("Graph Ideas", "Track imports and calls.", ["graph"])
    hits = search_by_keyword(book.all_notes(), "parsing")
    tagged = filter_by_tag(hits, "python")
    print(f"Matched {len(tagged)} note(s)")
    return serialize_notebook(book)


if __name__ == "__main__":
    print(run_demo())
