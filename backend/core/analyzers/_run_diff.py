"""What changed between two saved runs (as returned by db.get_run)."""

from __future__ import annotations

from typing import Any

from ._draft import code_mapper


def _snapshot(run: dict[str, Any], full: bool) -> dict[str, Any]:
    """Shape a saved run like the draft's snapshots so its diff can be reused.

    With `full` off, only what every algorithm version agrees on is kept: modules, symbols, lines.
    """
    modules: dict[str, dict] = {}
    symbols: dict[str, dict] = {}
    lines = 0
    for sym in run["symbols"]:
        if sym["kind"] == "module":
            modules[sym["stable_key"]] = {"path": sym["file"]}
            lines += int(sym["metrics"].get("lines", 0))
            continue
        entry = {"path": sym["file"], "line": sym.get("start_line")}
        if full:
            entry["signature"] = (sym.get("details") or {}).get("signature")
            entry["fingerprint"] = sym.get("fingerprint")
        symbols[sym["stable_key"]] = entry

    snapshot = {
        "generated_at": run["scanned_at"],
        "modules": modules,
        "symbols": symbols,
        "stats": {"modules": len(modules), "symbols": len(symbols), "lines": lines},
    }
    if not full:
        return snapshot

    findings: dict[str, set[str]] = {}
    for item in run["findings"]:
        subject = " <-> ".join(sorted(item["symbols"])) or item["description"]
        # The statement tells several unused imports of one module apart.
        statement = (item.get("details") or {}).get("statement")
        findings.setdefault(item["type"], set()).add(f"{subject}: {statement}" if statement else subject)

    def edges(kind: str) -> list[str]:
        return sorted(
            {f"{e['source']} -> {e['target']}" for e in run["edges"] if e["kind"] == kind and e["target"]}
        )

    snapshot["call_edges"] = edges("calls")
    snapshot["import_edges"] = edges("imports")
    snapshot["findings"] = {k: sorted(v) for k, v in findings.items()}
    snapshot["stats"]["findings"] = len(run["findings"])
    return snapshot


def diff_runs(old: dict[str, Any], new: dict[str, Any]) -> dict[str, Any]:
    """Diff `old` -> `new`. Different algorithm versions disagree about edges and findings on
    identical code, so those runs are compared on modules and symbols only."""

    def version(run: dict) -> tuple:
        return run.get("algorithm"), run.get("algorithm_version")

    same_algorithm = version(old) == version(new)
    diff = code_mapper.diff_snapshots(_snapshot(old, same_algorithm), _snapshot(new, same_algorithm))
    diff.pop("project", None)
    diff["same_algorithm"] = same_algorithm
    return diff
