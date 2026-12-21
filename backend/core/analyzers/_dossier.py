"""Onboarding dossier as data. The UI shows it and turns it into the downloadable markdown guide."""

from __future__ import annotations

from collections import Counter, defaultdict
from typing import Any

from ._draft import code_mapper as cm

READING_LIMIT = 20
FOUNDATION_LIMIT = 8


def _start_points(f) -> list[dict]:
    """Entry points of the project itself: starting in the tests does not explain a project."""
    return [e for e in f.entries if e["type"] != "test" and not cm._is_test_path(e["path"])]


def _flow(f, start: str, seen: set[str]) -> list[dict[str, Any]]:
    """Flat call tree of one entry point: rows in display order with their depth."""
    rows: list[dict[str, Any]] = []

    def walk(node: str, depth: int) -> None:
        kids = sorted(
            (k for k in f.cg.successors(node) if k != node),
            key=lambda k: (-len(f.cg.successors(k)), k),
        )
        for kid in kids[: cm.FLOW_CHILDREN]:
            repeated = kid in seen
            row: dict[str, Any] = {"id": kid, "depth": depth}
            if repeated:
                row["repeated"] = True
            if (f.cg.edge(node, kid) or {}).get("in_loop"):
                row["in_loop"] = True
            rows.append(row)
            if not repeated:
                seen.add(kid)
                if depth + 1 < cm.FLOW_DEPTH:
                    walk(kid, depth + 1)
        if len(kids) > cm.FLOW_CHILDREN:
            rows.append({"id": None, "depth": depth, "more": len(kids) - cm.FLOW_CHILDREN})

    seen.add(start)
    walk(start, 0)
    return rows


def _flows(f) -> list[dict[str, Any]]:
    def priority(entry: dict) -> int:
        return cm.ENTRY_PRIORITY.get(entry["type"], 5)

    entries = sorted(
        (e for e in _start_points(f) if f.cg.successors(e["id"])),
        key=lambda e: (priority(e), e["id"]),
    )[: cm.FLOW_CANDIDATES]
    reach = {e["id"]: len(f.cg.reach(e["id"], "out", 0)) for e in entries}
    entries.sort(key=lambda e: (priority(e), -reach[e["id"]], e["id"]))
    kinds: dict[str, str] = {}
    for e in entries:  # one symbol can be an entry point in several ways: keep the first
        kinds.setdefault(e["id"], e["type"])
    starts = list(kinds.items())[: cm.FLOW_ENTRIES]

    if not starts:
        # A library without scripts or __all__: the public functions that reach the most code.
        public = [
            n
            for n, a in f.cg.nodes.items()
            if a.get("kind") in ("function", "method")
            and not a.get("stub")
            and not cm._is_test_path(a.get("path") or "")
            and f.cg.successors(n)
            and not any(p.startswith("_") for p in a.get("qualified_name", "_").split("."))
        ]
        public.sort(key=lambda n: (-len(f.cg.successors(n)), n))
        reach = {n: len(f.cg.reach(n, "out", 0)) for n in public[: cm.FLOW_CANDIDATES]}
        starts = [(n, "public") for n in sorted(reach, key=lambda n: (-reach[n], n))[:5]]

    seen: set[str] = set()
    return [
        {"id": start, "type": kind, "reaches": reach[start], "calls": _flow(f, start, seen)}
        for start, kind in starts
    ]


def _architecture(f) -> dict[str, Any]:
    component, level = cm._components(f)
    members: dict[str, list[str]] = defaultdict(list)
    for module, group in component.items():
        members[group].append(module)
    links: Counter = Counter()
    for (src, dst), edge in f.ig.edges.items():
        a, b = component.get(src), component.get(dst)
        if a and b and a != b:
            links[(a, b)] += edge["count"]
    depends, used_by = defaultdict(list), defaultdict(list)
    for a, b in sorted(links):
        depends[a].append(b)
        used_by[b].append(a)
    groups = [
        {
            "name": name,
            "modules": len(members[name]),
            "lines": sum(f.mod[m].line_count for m in members[name]),
            "depends_on": depends[name],
            "used_by": used_by[name],
            "in_cycle": len(comp) > 1,
        }
        for comp in cm._scc(sorted(members), lambda n: depends.get(n, []))  # foundations first
        for name in comp
    ]
    return {"level": level, "groups": groups}


def _is_test(f, module: str) -> bool:
    return cm._is_test_path(cm._rel(f.mod[module].path))


def _reading_order(f) -> tuple[list[dict[str, Any]], list[str]]:
    """Entry-point modules first, then what they import, breadth-first."""
    start: list[str] = []
    for e in sorted(_start_points(f), key=lambda e: (cm.ENTRY_PRIORITY.get(e["type"], 5), e["id"])):
        module = f.module_of(e["id"])
        if e["type"] != "exported" and module in f.mod and module not in start:
            start.append(module)
    label = "entry point"
    if not start:
        # Tests import the code they test, so an import from a test does not count.
        code = [n for n in f.mod if not _is_test(f, n)] or list(f.mod)
        roots = (n for n in code if not any(p in code for p in f.ig.predecessors(n)))
        start = sorted(roots, key=lambda n: (-f.mod[n].line_count, n))[:3]
        label = "no other module imports it"

    why = {s: label for s in start}
    queue = list(start)
    for current in queue:  # grows while iterating; `why` keeps every module unique
        if len(queue) >= READING_LIMIT:
            break
        for dep in f.ig.successors(current):
            if dep in f.mod and dep not in why:
                why[dep] = f"used by {current}"
                queue.append(dep)
    order = [
        {"module": n, "why": why[n], "summary": cm._doc_summary(f.mod[n].docstring)}
        for n in queue[:READING_LIMIT]
    ]
    foundations = [
        n
        for n in f.mod
        if len(f.ig.predecessors(n)) >= 2 and not any(s in f.mod for s in f.ig.successors(n))
    ]
    foundations.sort(key=lambda n: (-len(f.ig.predecessors(n)), n))
    return order, foundations[:FOUNDATION_LIMIT]


def build(result) -> dict[str, Any]:
    f = cm._Facts(result)
    order, foundations = _reading_order(f)
    return {
        "flows": _flows(f),
        "architecture": _architecture(f),
        "reading_order": order,
        "foundations": foundations,
    }
