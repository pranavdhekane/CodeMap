"""Algorithm basic_algo_2: everything the `Main_Algo_draft` pipeline can find in a Python project.

On top of basic_algo_1 (symbols, edges, cycles, recursion, dead code, import issues) it keeps
locations, docstrings, fingerprints and call sites, and adds entry points, fan-in / fan-out, call
depth, blast radius, complexity, loop findings, parse errors, call-resolution coverage and the
onboarding dossier.
"""

from __future__ import annotations

import hashlib
import os
from collections import defaultdict
from typing import Any

from ..engine import (
    Algorithm,
    AlgorithmInput,
    AlgorithmOutput,
    EdgeOut,
    FileOut,
    FindingOut,
    SignatureItem,
    SymbolOut,
    register,
)
from . import _dossier
from ._complexity import function_complexity
from ._draft import code_mapper as cm

LONG_FILE_LINES = 500
COMPLEX_FUNCTION = 11  # McCabe: above 10 is "complex", above 20 is "high risk"
VERY_COMPLEX_FUNCTION = 21
MAX_SITES = 20  # call sites kept per edge; `count` always has the real total
CONFIDENCE = {"certain": 1.0, "likely": 0.8, "uncertain": 0.5}


def _compact(values: dict[str, Any]) -> dict[str, Any] | None:
    """Drop empty values so rows stay small; None when nothing is left."""
    kept = {k: v for k, v in values.items() if v not in (None, False, "", [], {})}
    return kept or None


def _real_key(node_id: str) -> str:
    """`pkg.mod.<module>` and `pkg.mod.<main>` are code of the module itself."""
    for scope in (cm.MODULE_SCOPE, cm.MAIN_SCOPE):
        if node_id.endswith(f".{scope}"):
            return node_id[: -len(scope) - 1]
    return node_id


def _blast_radius(graph) -> dict[str, int]:
    """Node -> how many symbols reach it directly or indirectly (what a change could affect)."""
    bit: dict[str, int] = {}
    for node in graph.nodes:  # module-level scopes share the bit of their module
        bit.setdefault(_real_key(node), len(bit))
    reached_by: dict[str, int] = {}
    components = cm._scc(sorted(graph.nodes), graph.successors)
    for comp in reversed(components):  # callers before callees
        mask = 0
        for node in comp:
            if len(comp) > 1:
                mask |= 1 << bit[_real_key(node)]
            for caller in graph.predecessors(node):
                mask |= (1 << bit[_real_key(caller)]) | reached_by.get(caller, 0)
        for node in comp:
            reached_by[node] = mask
    return {n: (mask & ~(1 << bit[_real_key(n)])).bit_count() for n, mask in reached_by.items()}


def _graph_numbers(graph) -> dict[str, dict[str, int]]:
    """Node -> fan-in, fan-out, length of the longest chain below it, blast radius."""
    depth = {r["id"]: r["value"] for r in cm._graph_metrics(graph, len(graph.nodes))["deepest"]}
    blast = _blast_radius(graph)
    return {
        n: {
            "fan_in": sum(p != n for p in graph.predecessors(n)),
            "fan_out": sum(s != n for s in graph.successors(n)),
            "depth": depth.get(n, 0),
            "blast_radius": blast[n],
        }
        for n in graph.nodes
    }


def _split_arg(arg: str) -> tuple[str, str | None, bool]:
    """`retries: int = 3` -> ("retries", "int", True)."""
    if ":" in arg.partition("=")[0]:
        declared, default, _ = arg.partition(" = ")
        name, _, annotation = declared.partition(":")
        return name.strip(), annotation.strip(), bool(default)
    name, default, _ = arg.partition("=")
    return name.strip(), None, bool(default)


def _signature(fn) -> tuple[list[SignatureItem], str]:
    """Signature as rows, and as one line with default values shown as `...` (they can hold data)."""
    items, shown = [], []
    for position, arg in enumerate(fn.args):
        name, annotation, has_default = _split_arg(arg)
        text = f"{name}: {annotation}" if annotation else name
        shown.append(f"{text} = ..." if has_default else text)
        if name != "*":  # the bare `*` only separates keyword-only parameters
            items.append(SignatureItem(role="parameter", name=name, type=annotation, position=position))
    line = f"{'async ' if fn.is_async else ''}def {fn.name}({', '.join(shown)})"
    if fn.returns:
        items.append(SignatureItem(role="return", name="", type=fn.returns))
        line += f" -> {fn.returns}"
    return items, line


class _Mapper:
    """Turns one PipelineResult into files, edges, findings and the run summary."""

    def __init__(self, root: str, result, max_bytes: int):
        self.root, self.result, self.max_bytes = root, result, max_bytes
        self.resolver = result.resolver
        self.call_graph, self.import_graph = result.graphs["call"], result.graphs["import"]
        self.analysis = result.analysis
        self.keys: set[str] = set()
        self.complex_functions: list[tuple[str, int, str, int]] = []
        self.edges: dict[tuple, EdgeOut] = {}
        self.findings: list[FindingOut] = []
        self.entries: dict[str, list[dict]] = defaultdict(list)
        for e in self.analysis["entry_points"]:
            entry = {k: e[k] for k in ("type", "confidence", "detail", "line")}
            self.entries[_real_key(e["id"])].append(entry)
        # Modules that were parsed and own their dotted name.
        self.modules = [
            m
            for m in result.modules
            if not m.error and self.resolver.mod_by_name.get(m.module_name) is m
        ]

    # ---- files and symbols ----

    def build_files(self) -> list[FileOut]:
        self.call_numbers = _graph_numbers(self.call_graph)
        self.import_numbers = _graph_numbers(self.import_graph)
        return [self._file(m) for m in self.result.modules]

    def _file(self, m) -> FileOut:
        content_hash = None
        try:
            with open(os.path.join(self.root, m.path), "rb") as fh:
                content_hash = hashlib.sha256(fh.read()).hexdigest()
        except OSError:
            pass
        file = FileOut(path=cm._rel(m.path), content_hash=content_hash, parse_error=m.error)
        if m.module_name in self.keys:  # same dotted name as another file: listed in summary.warnings
            return file
        self._add_module(file, m)
        for c in m.classes:
            self._add_class(file, m, c)
        complexity = function_complexity(self.root, m, self.max_bytes) if m.functions else {}
        for fn in m.functions:
            self._add_function(file, m, fn, complexity.get((fn.qualified_name, fn.line), 1))
        return file

    def _add(self, file: FileOut, key: str, **fields) -> None:
        self.keys.add(key)
        file.symbols.append(SymbolOut(stable_key=key, **fields))

    def _parent(self, m, qualified_name: str) -> str:
        owner = f"{m.module_name}.{qualified_name.rpartition('.')[0]}"
        return owner if "." in qualified_name and owner in self.keys else m.module_name

    def _add_module(self, file: FileOut, m) -> None:
        self._add(
            file,
            m.module_name,
            name=m.module_name.rsplit(".", 1)[-1],
            kind="module",
            start_line=1,
            end_line=max(m.line_count, 1),
            docstring=m.docstring,
            metrics={
                "lines": m.line_count,
                "classes": len(m.classes),
                "functions": len(m.functions),
                **self.import_numbers.get(m.module_name, {}),
            },
            details=_compact(
                {
                    "is_package": m.is_package,
                    "is_stub": m.is_stub,
                    "exports": m.exports,
                    "aliases": {a.name: a.target for a in m.aliases},
                    "entry_points": self.entries.get(m.module_name),
                }
            ),
        )

    def _add_class(self, file: FileOut, m, c) -> None:
        key = f"{m.module_name}.{c.qualified_name}"
        if key in self.keys:
            return
        node = self.call_graph.nodes.get(key, {})
        self._add(
            file,
            key,
            name=c.name,
            kind="class",
            parent_key=self._parent(m, c.qualified_name),
            start_line=c.line,
            end_line=c.end_line or None,
            docstring=c.docstring,
            metrics={
                "lines": c.end_line - c.line + 1 if c.end_line else 0,
                "methods": len(c.methods),
                "bases": len(c.bases),
                "instantiated_from": len(node.get("instantiated_from", [])),
            },
            details=_compact(
                {
                    "bases": c.bases,
                    "decorators": c.decorators,
                    "exported": node.get("exported"),
                    "entry_points": self.entries.get(key),
                }
            ),
        )

    def _add_function(self, file: FileOut, m, fn, complexity: int) -> None:
        key = f"{m.module_name}.{fn.qualified_name}"
        if key in self.keys:  # e.g. a property and its setter
            return
        node = self.call_graph.nodes.get(key, {})
        signature, signature_line = _signature(fn)
        self._add(
            file,
            key,
            name=fn.name,
            kind="method" if fn.enclosing_class else "function",
            parent_key=self._parent(m, fn.qualified_name),
            start_line=fn.line,
            end_line=fn.end_line or None,
            docstring=fn.docstring,
            fingerprint=fn.fingerprint or None,
            signature=signature,
            metrics={
                "lines": fn.end_line - fn.line + 1 if fn.end_line else 0,
                "complexity": complexity,
                "calls": len(fn.calls),
                "loops": len(fn.loops),
                "loop_depth": max((lp.depth for lp in fn.loops), default=0),
                "unresolved_calls": node.get("unresolved_calls", 0),
                **self.call_numbers.get(key, {}),
            },
            details=_compact(
                {
                    "signature": signature_line,
                    "is_async": fn.is_async,
                    "decorators": fn.decorators,
                    "exported": node.get("exported"),
                    "entry_points": self.entries.get(key),
                }
            ),
        )
        if complexity >= COMPLEX_FUNCTION:
            self.complex_functions.append((key, complexity, file.path, fn.line))

    # ---- edges ----

    def _edge(self, src, dst, kind, reference, resolution, confidence, sites, **extra) -> None:
        """Add an edge, or add `sites` to it when it is already there."""
        src = _real_key(src)
        if src not in self.keys:
            return
        dst = dst if dst in self.keys else None
        key = (src, dst, kind, None if dst else (reference, resolution))
        lines = [s["line"] for s in sites]
        extra = _compact(extra) or {}
        edge = self.edges.get(key)
        if edge is None:
            self.edges[key] = EdgeOut(
                source_key=src,
                target_key=dst,
                kind=kind,
                target_reference=reference,
                resolution=resolution,
                confidence=confidence,
                line=min(lines),
                details={"count": len(sites), "sites": sites[:MAX_SITES], **extra},
            )
            return
        edge.confidence = max(edge.confidence, confidence)
        edge.line = min(edge.line, *lines)
        edge.details["count"] += len(sites)
        edge.details["sites"] = (edge.details["sites"] + sites)[:MAX_SITES]
        edge.details.update(extra)

    def build_edges(self) -> list[EdgeOut]:
        self._inherit_edges()
        self._import_edges()
        self._call_edges()
        return list(self.edges.values())

    def _inherit_edges(self) -> None:
        resolutions = {"project": "internal", "external": "external", "unknown": "unresolved"}
        for m in self.modules:
            for c in m.classes:
                key = f"{m.module_name}.{c.qualified_name}"
                if key not in self.resolver._classes:
                    continue
                for kind, ref in self.resolver._class_bases(key):
                    confidence = 0.5 if kind == "unknown" else 1.0
                    self._edge(key, ref, "inherits", ref, resolutions[kind], confidence, [{"line": c.line}])

    def _import_edges(self) -> None:
        for (src, dst), edge in sorted(self.import_graph.edges.items()):
            # A namespace folder has no symbol to point at, but it is still part of the project.
            self._edge(
                src, dst, "imports", dst, "internal", 1.0, edge["sites"],
                deferred=not edge["top_level"],
                typing_only=all(s.get("type_checking") for s in edge["sites"]),
            )
        for m in self.modules:
            for imp in m.imports:
                if imp.origin == "internal":
                    continue
                origin = imp.origin or "unresolved"
                self._edge(
                    m.module_name, None, "imports",
                    imp.abs_module or imp.module or imp.describe(),
                    origin,
                    0.5 if origin == "unresolved" else 1.0,
                    [{"line": imp.line, "statement": imp.describe(), "scope": imp.scope}],
                )

    def _call_edges(self) -> None:
        for (src, dst), edge in sorted(self.call_graph.edges.items()):
            self._edge(
                src, dst, "calls", dst, "internal",
                CONFIDENCE[cm._edge_confidence(edge)],
                edge["sites"],
                in_loop=edge["in_loop"],
                inferred=all(s.get("inferred") for s in edge["sites"]),
            )
        for m in self.modules:
            for scope in (*m.functions, m.module_scope, m.main_block):
                for call in scope.calls if scope else ():
                    if call.status == "external":
                        reference = call.target or call.name
                        # The note can carry more, e.g. "stdlib, via super()"
                        resolution = (call.note or "external").partition(",")[0]
                    elif call.status == "unresolved":
                        reference, resolution = call.name, "unresolved"
                    else:
                        continue
                    self._edge(
                        f"{m.module_name}.{scope.qualified_name}", None, "calls",
                        reference,
                        resolution,
                        0.5 if resolution == "unresolved" else 0.9,
                        [{"line": call.line, "loop_depth": call.loop_depth}],
                        in_loop=call.loop_depth > 0,
                        reason=call.reason,
                    )

    # ---- findings ----

    def _find(self, type_, severity, certainty, description, keys, **details) -> None:
        real_keys = dict.fromkeys(_real_key(k) for k in keys)
        self.findings.append(
            FindingOut(
                type=type_,
                severity=severity,
                certainty=certainty,
                description=description,
                symbol_keys=[k for k in real_keys if k in self.keys],
                details=_compact(details),
            )
        )

    def build_findings(self) -> list[FindingOut]:
        for m in self.result.modules:
            if m.error:
                path = cm._rel(m.path)
                text = f"{path} could not be analyzed: {m.error}"
                self._find("parse_error", "high", "certain", text, [m.module_name], path=path)
        self._cycle_findings()
        self._loop_findings()
        self._dead_code_findings()
        self._import_findings()
        for key, score, path, line in self.complex_functions:
            self._find(
                "high_complexity", "high" if score >= VERY_COMPLEX_FUNCTION else "medium", "certain",
                f"'{key}' has a cyclomatic complexity of {score}", [key],
                path=path, line=line, complexity=score,
            )
        for m in self.modules:
            if m.line_count > LONG_FILE_LINES:
                path = cm._rel(m.path)
                text = f"{path} is {m.line_count} lines long (threshold: {LONG_FILE_LINES})"
                self._find("long_file", "low", "certain", text, [m.module_name], path=path)
        return self.findings

    def _cycle_findings(self) -> None:
        cycles, recursion = self.analysis["cycles"], self.analysis["recursion"]
        for c in cycles["import"]:
            severity = {"import-time": "high", "deferred": "medium"}.get(c["kind"], "low")
            text = f"Import cycle ({c['kind']}): {' -> '.join(c['example_cycle'])}"
            self._find(
                "import_cycle", severity, c["confidence"], text, c["members"],
                kind=c["kind"], size=c["size"], hops=c["hops"],
            )
        lengths = {r["id"]: r["cycle_length"] for r in recursion["indirect"] if r["cycle_length"]}
        for c in cycles["call"]:
            path = " -> ".join(_real_key(n) for n in c["example_cycle"])
            self._find(
                "call_cycle", "high", c["confidence"],
                f"Call cycle of {c['size']} functions: {path}", c["members"],
                size=c["size"], hops=c["hops"],
                cycle_lengths={n: lengths[n] for n in c["members"] if n in lengths},
            )
        for r in recursion["direct"]:
            self._find(
                "recursion", "low", r["confidence"], f"'{r['id']}' calls itself", [r["id"]],
                path=r["path"], line=r["line"], lines=r["call_lines"],
            )

    def _loop_findings(self) -> None:
        for r in self.analysis["loops"]["nested"]:
            self._find(
                "nested_loop", "medium" if r["max_depth"] >= 3 else "low", "certain",
                f"'{_real_key(r['id'])}' nests loops {r['max_depth']} levels deep", [r["id"]],
                path=r["path"], line=r["line"], loops=r["loops"], max_depth=r["max_depth"],
            )
        effect = {
            "recursive": "is recursive",
            "loops": "contains loops",
            "indirect": "leads to code that loops or recurses",
        }
        for r in self.analysis["loops"]["calls_in_loops"]:
            why = " and ".join(effect[w] for w in r["why"])
            self._find(
                "call_in_loop", "low" if r["why"] == ["indirect"] else "medium", r["confidence"],
                f"'{_real_key(r['caller'])}' calls '{r['callee']}' inside a loop, and it {why}",
                [r["caller"], r["callee"]],
                path=r["path"], line=r["lines"][0], lines=r["lines"], max_depth=r["max_loop_depth"],
            )

    def _dead_code_findings(self) -> None:
        texts = {
            "no-callers": "Nothing in the project uses {kind} '{id}'",
            "only-called-by-dead-code": "Only dead code uses {kind} '{id}'",
            "unreachable-cycle": "Nothing outside its own call cycle uses {kind} '{id}'",
        }
        for d in self.analysis["dead_code"]:
            self._find(
                "dead_code", "low" if d["confidence"] == "uncertain" else "medium", d["confidence"],
                texts[d["category"]].format(**d), [d["id"]],
                path=d["path"], line=d["line"], category=d["category"], reasons=d["reasons"],
                callers=d.get("callers"), contains=d.get("contains"),
            )

    def _import_findings(self) -> None:
        issues = self.analysis["imports"]
        for i in issues["unused"]:
            text = f"'{i['name']}' is imported but not used in {i['module']}"
            self._import_finding("unused_import", "low", text, i)
        for i in issues["missing"]:
            text = f"{i['module']} imports '{i['name']}', which was not found in the project"
            self._import_finding("missing_import", "high", text, i)

    def _import_finding(self, type_: str, severity: str, text: str, issue: dict) -> None:
        self._find(
            type_, severity, issue["confidence"], text, [issue["module"]],
            path=issue["path"], line=issue["line"], statement=issue["statement"],
            reasons=[issue["reason"]] if issue["reason"] else None,
        )

    # ---- run summary ----

    def build_summary(
        self, files: list[FileOut], edges: list[EdgeOut], findings: list[FindingOut]
    ) -> dict[str, Any]:
        a, stats = self.analysis, self.resolver.stats
        symbols = [s for f in files for s in f.symbols]
        cycles = [f for f in findings if f.type in ("import_cycle", "call_cycle")]
        reasons = dict(sorted(stats.by_reason.items()))
        graph_keys = ("nodes", "edges", "nodes_in_cycles", "max_chain_depth", "longest_chain")
        return {
            # Read by the run lists, so they do not have to count rows.
            "counts": {
                "files_count": len(files),
                "modules_count": sum(s.kind == "module" for s in symbols),
                "symbols_count": len(symbols),
                "edges_count": len(edges),
                "cycles_count": len(cycles),
                "cycle_note": cycles[0].description if cycles else None,
            },
            "resolution": {
                "calls": stats.total,
                "resolved": stats.resolved(),
                "percent": round(stats.percent(), 1),
                "by_status": dict(sorted(stats.by_status.items())),
                "external_kinds": dict(sorted(stats.external_kinds.items())),
                "inferred": stats.inferred,
                "unresolved_reasons": reasons,
                "reason_help": {r: cm.REASON_HELP[r] for r in reasons if r in cm.REASON_HELP},
            },
            "graphs": {
                "call": {k: a["metrics"]["call_graph"][k] for k in graph_keys},
                "import": {k: a["metrics"]["import_graph"][k] for k in graph_keys},
            },
            "loops": a["loops"]["summary"],
            "dead_code_excluded": a["dead_code_excluded"],
            "warnings": self.result.warnings,
            "notes": a["notes"],
            "options": self.result.options,
            "timings_s": self.result.timings,
            "dossier": _dossier.build(self.result),
        }


@register
class BasicAlgo2(Algorithm):
    name = "basic_algo_2"
    version = "2.0"
    mapper = _Mapper

    def run(self, data: AlgorithmInput) -> AlgorithmOutput:
        root = os.path.abspath(data.project_path)
        options = data.options or {}
        max_bytes = int(options.get("max_bytes", cm.MAX_FILE_BYTES))
        result = cm.run_pipeline(
            root,
            ignore=options.get("ignore", []),
            min_confidence=options.get("min_confidence", "uncertain"),
            max_bytes=max_bytes,
        )
        mapper = self.mapper(root, result, max_bytes)
        files = mapper.build_files()
        edges = mapper.build_edges()
        findings = mapper.build_findings()
        return AlgorithmOutput(
            algorithm=self.name,
            version=self.version,
            files=files,
            edges=edges,
            findings=findings,
            summary=mapper.build_summary(files, edges, findings),
        )
