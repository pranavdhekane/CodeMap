"""Turns an analysis into the CLI's text summary and markdown onboarding report."""

from __future__ import annotations

import re
from collections.abc import Iterable

from ..core.analyzers._draft import code_mapper
from ..core.engine import AlgorithmOutput, FindingOut, SymbolOut

TEXT_ROWS = 5
REPORT_ROWS = 10
COMPLEX_FROM = 5
SEVERITIES = ("high", "medium", "low")

Section = tuple[str, list[str]]


def _plural(count: int, word: str, many: str | None = None) -> str:
    return f"{count:,} {word if count == 1 else many or word + 's'}"


def _symbols(result: AlgorithmOutput) -> list[tuple[str, SymbolOut]]:
    """(file path, symbol) for everything outside the tests."""
    return [(f.path, s) for f in result.files if not code_mapper._is_test_path(f.path) for s in f.symbols]


def _capped(rows: list[str], limit: int | None) -> list[str]:
    if limit is None or len(rows) <= limit:
        return rows
    return [*rows[:limit], f"and {len(rows) - limit:,} more"]


def _finding_line(finding: FindingOut) -> str:
    details = finding.details or {}
    where = details.get("path")
    if where and details.get("line"):
        where = f"{where}:{details['line']}"
    notes = [where, None if finding.certainty == "certain" else finding.certainty]
    extra = ", ".join(note for note in notes if note)
    return f"{finding.description} ({extra})" if extra else finding.description


def _ranked(symbols: list[tuple[str, SymbolOut]], metric: str, minimum: int, label: str) -> list[str]:
    """Functions with the highest value first. `label` says what the value means."""
    rows = [(s.metrics.get(metric, 0), path, s) for path, s in symbols if s.kind in ("function", "method")]
    rows = sorted((r for r in rows if r[0] >= minimum), key=lambda r: (-r[0], r[2].stable_key))
    return [f"{s.stable_key} ({path}:{s.start_line}): {label.format(int(value))}" for value, path, s in rows]


def _sections(result: AlgorithmOutput, rows: int, full_dead_code: bool) -> list[Section]:
    symbols = _symbols(result)
    kinds = [s.kind for f in result.files for s in f.symbols]
    functions = kinds.count("function") + kinds.count("method")
    summary = result.summary or {}
    resolution = summary["resolution"]

    entries = list(
        dict.fromkeys(
            f"{s.stable_key} ({path}:{entry.get('line') or s.start_line or 1}): {entry['detail']}"
            for path, s in symbols
            for entry in (s.details or {}).get("entry_points", ())
            if entry["type"] != "test"
        )
    )
    reading = [
        f"{item['module']} ({item['why']})" + (f": {item['summary']}" if item["summary"] else "")
        for item in summary["dossier"]["reading_order"]
    ]

    def of_type(*types: str) -> list[str]:
        found = [f for f in result.findings if f.type in types]
        return [_finding_line(f) for f in sorted(found, key=lambda f: SEVERITIES.index(f.severity))]

    shown = {"dead_code", "import_cycle", "call_cycle", "high_complexity"}
    other = [
        _finding_line(f)
        for severity in ("high", "medium")
        for f in result.findings
        if f.severity == severity and f.type not in shown
    ]
    minor = sum(f.severity == "low" and f.type not in shown for f in result.findings)
    if minor:
        other = [*_capped(other, rows), f"{_plural(minor, 'minor finding')} (use --format json to see all)"]

    sections: list[Section] = [
        (
            "Overview",
            [
                f"{_plural(len(result.files), 'Python file')}, {_plural(functions, 'function')}, "
                f"{_plural(kinds.count('class'), 'class', 'classes')}",
                f"{resolution['percent']}% of {_plural(resolution['calls'], 'call')} could be followed",
                *summary["warnings"],
            ],
        ),
        ("Entry points", _capped(entries, rows)),
        ("Main modules, in reading order", _capped(reading, rows)),
        ("Circular dependencies", _capped(of_type("import_cycle", "call_cycle"), rows)),
        ("Riskiest to change", _ranked(symbols, "blast_radius", 1, "a change can affect {}")[:rows]),
        ("Most complex", _ranked(symbols, "complexity", COMPLEX_FROM, "complexity {}")[:rows]),
        ("Dead code", _capped(of_type("dead_code"), None if full_dead_code else rows)),
        ("Other findings", other if minor else _capped(other, rows)),
    ]
    return [(title, lines or ["None found"]) for title, lines in sections]


def render_text(result: AlgorithmOutput, name: str) -> str:
    """A short summary for the terminal."""
    blocks = [f"CodeMap: {name}"]
    for title, lines in _sections(result, TEXT_ROWS, full_dead_code=False):
        blocks.append("\n".join([title, *(f"  - {_one_line(line)}" for line in lines)]))
    return "\n\n".join(blocks) + "\n"


def _one_line(text: str) -> str:
    return " ".join(text.split())


def _prose(text: str) -> str:
    """Text from the analyzed code: keep it from being read as markdown or HTML."""
    # An underscore inside a word is safe, one at its edge (__init__) is not.
    return re.sub(r"([\\`*<\[\]|]|^>|(?<![A-Za-z0-9])_|_(?![A-Za-z0-9]))", r"\\\1", _one_line(text))


def _doc_lines(symbol: SymbolOut) -> Iterable[str]:
    details = symbol.details or {}
    doc = details.get("doc") or {}
    signature = details.get("signature") or f"{symbol.kind} {symbol.name}"
    summary = doc.get("summary") or symbol.docstring or "No notes"
    yield f"- `{_one_line(signature).replace('`', chr(39))}` (line {symbol.start_line}): {_prose(summary)}"
    if doc.get("effects"):
        yield f"  - Side effects: {_prose('; '.join(doc['effects']))}"


def render_markdown(result: AlgorithmOutput, name: str) -> str:
    """The onboarding report: the summary, every dead-code finding, and docs per file."""
    blocks = [
        f"# {_prose(name)}: onboarding report",
        "Made by CodeMap on this computer. The code was read, not run, "
        "so check anything marked likely or uncertain by hand.",
    ]
    for title, lines in _sections(result, REPORT_ROWS, full_dead_code=True):
        blocks += [f"## {title}", "\n".join(f"- {_prose(line)}" for line in lines)]

    blocks += ["## Code docs", "Tests are left out."]
    for file in result.files:
        if code_mapper._is_test_path(file.path):
            continue
        blocks.append(f"### `{file.path}`")
        if file.parse_error:
            blocks.append(f"Could not be read: {_prose(file.parse_error)}")
            continue
        module = next((s for s in file.symbols if s.kind == "module"), None)
        about = ((module.details or {}).get("doc") or {}).get("summary") if module else None
        if about:
            blocks.append(_prose(about))
        docs = [line for s in file.symbols if s.kind != "module" for line in _doc_lines(s)]
        if docs:
            blocks.append("\n".join(docs))
    return "\n\n".join(blocks) + "\n"
