"""Plain-language documentation for one module, written by rules from its syntax tree (no AI).

For every function: what it does, its steps in order, inputs, results, errors and what it touches
outside itself. The author's own notes (docstrings) always win; anything else is marked as derived
so the reader knows how far to trust it. Text in `backticks` is code.
"""

from __future__ import annotations

import ast
import copy
import os
import re
from typing import Any

from ..engine._db_common import doc_summary
from ._draft import code_mapper as cm

MAX_STEPS = 40  # per function; the rest is counted, not listed
MAX_DEPTH = 5
MAX_CODE_LINES = 6  # expressions over more source lines are never quoted
CODE_LIMIT = 70  # longer expressions are described instead of quoted
TEXT_LIMIT = 40  # longer string literals are shortened
MAX_NAMES = 6

_FUNCS = (ast.FunctionDef, ast.AsyncFunctionDef)
_DEFS = (*_FUNCS, ast.ClassDef, ast.Lambda)


# ---- code as text ----


class _Shorten(ast.NodeTransformer):
    """Shorten long texts, or hide every literal that could be data when `keep_text` is off."""

    def __init__(self, keep_text: bool):
        self.keep_text = keep_text

    def visit_Constant(self, node: ast.Constant) -> ast.AST:
        if isinstance(node.value, (str, bytes)):
            if self.keep_text and len(node.value) <= TEXT_LIMIT:
                return node
            if self.keep_text and isinstance(node.value, str):
                return ast.Constant(node.value[: TEXT_LIMIT - 3] + "...")
            return ast.Constant("...")
        if self.keep_text or node.value is None or node.value is ... or node.value in (0, 1, 2):
            return node
        return ast.Name("...")

    def visit_JoinedStr(self, node: ast.JoinedStr) -> ast.AST:
        return self.generic_visit(node) if self.keep_text else ast.Constant("...")


def _names(names: list[str], limit: int = MAX_NAMES) -> str:
    """`a`, `b` and 3 more."""
    shown = [f"`{n}`" for n in names[:limit]]
    hidden = len(names) - len(shown)
    if hidden:
        return f"{', '.join(shown)} and {hidden} more"
    return " and ".join([", ".join(shown[:-1]), shown[-1]]) if len(shown) > 1 else "".join(shown)


def _plural(count: int, word: str) -> str:
    return f"{count} {word}{'' if count == 1 else 'es' if word.endswith('s') else 's'}"


class _Writer:
    """Turns syntax tree nodes into phrases."""

    def __init__(self, keep_text: bool):
        self.keep_text = keep_text
        self.cache: dict[ast.AST, str] = {}

    def code(self, node: ast.AST, limit: int = CODE_LIMIT) -> str | None:
        """The node as `code`, or None when it is too long to read inline."""
        text = self.cache.get(node)
        if text is None:
            text = self.cache[node] = self._source(node)
        return f"`{text}`" if 0 < len(text) <= limit else None

    def _source(self, node: ast.AST) -> str:
        """Source of the node on one line; empty when it cannot be shown inline."""
        if getattr(node, "end_lineno", 0) - getattr(node, "lineno", 0) > MAX_CODE_LINES:
            return ""
        has_text = any(isinstance(n, (ast.Constant, ast.JoinedStr)) for n in ast.walk(node))
        text = ast.unparse(_Shorten(self.keep_text).visit(copy.deepcopy(node)) if has_text else node)
        if isinstance(node, ast.Tuple) and isinstance(node.ctx, ast.Store):
            text = text.strip("()")
        return "" if "\n" in text or "`" in text else text

    def value(self, node: ast.AST) -> str:
        """An expression as a noun phrase."""
        if isinstance(node, ast.Await):
            node = node.value
        if short := self.code(node):
            return short
        if isinstance(node, ast.Call):
            return self.call(node)
        if isinstance(node, (ast.ListComp, ast.SetComp, ast.GeneratorExp, ast.DictComp)):
            kind = {ast.SetComp: "a set", ast.DictComp: "a dictionary"}.get(type(node), "a list")
            source = self.code(node.generators[0].iter) or "other values"
            only = ", keeping only some items" if any(g.ifs for g in node.generators) else ""
            return f"{kind} built from {source}{only}"
        if isinstance(node, ast.Dict):
            keys = [k.value for k in node.keys if isinstance(k, ast.Constant) and isinstance(k.value, str)]
            if keys and self.keep_text and not any("`" in k for k in keys):
                return f"a dictionary with {_names(keys)}"
            return f"a dictionary with {_plural(len(node.keys), 'entry')}".replace("entrys", "entries")
        if isinstance(node, (ast.List, ast.Set)):
            return f"a {'list' if isinstance(node, ast.List) else 'set'} of {_plural(len(node.elts), 'item')}"
        if isinstance(node, ast.Tuple):
            return " and ".join(self.value(e) for e in node.elts) if len(node.elts) <= 3 else (
                f"{len(node.elts)} values together"
            )
        if isinstance(node, ast.IfExp):
            return f"{self.value(node.body)} or {self.value(node.orelse)}, depending on {self.condition(node.test)}"
        if isinstance(node, (ast.JoinedStr, ast.Constant)):
            return "a text" if isinstance(node, ast.JoinedStr) or isinstance(node.value, str) else "a value"
        if isinstance(node, (ast.BoolOp, ast.Compare)):
            return self.condition(node)
        used = _loaded_names(node)
        return f"a value worked out from {_names(used)}" if used else "a computed value"

    def call(self, node: ast.Call) -> str:
        """`f(a, b)`, or `f(...)` when the arguments are long."""
        if short := self.code(node):
            return short
        name = _call_name(node)
        return f"`{name}(...)`" if name else "a function"

    def condition(self, node: ast.AST) -> str:
        if short := self.code(node, CODE_LIMIT + 20):
            return short
        used = _loaded_names(node)
        return f"a condition on {_names(used)}" if used else "a condition"


def _call_name(node: ast.Call) -> str:
    """Dotted name of what is called; `(...)` stands for a call in the middle of a chain."""
    parts, func = [], node.func
    while isinstance(func, ast.Attribute):
        parts.append(func.attr)
        func = func.value
    if isinstance(func, ast.Name):
        parts.append(func.id)
    elif not parts:
        return ""
    return ".".join(reversed(parts))


def _loaded_names(node: ast.AST) -> list[str]:
    called = {id(n.func) for n in ast.walk(node) if isinstance(n, ast.Call)}
    bound = {n.id for n in ast.walk(node) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)}
    names = (
        n.id
        for n in ast.walk(node)
        if isinstance(n, ast.Name) and id(n) not in called and n.id not in bound and n.id != "self"
    )
    return list(dict.fromkeys(names))


def _own_nodes(body: list[ast.stmt]):
    """Every node of a body in source order, without nested functions and classes."""
    stack = list(reversed(body))
    while stack:
        node = stack.pop()
        yield node
        if not isinstance(node, _DEFS):
            stack.extend(reversed(list(ast.iter_child_nodes(node))))


# ---- steps ----


class _Steps:
    """The body of one function as an ordered list of steps."""

    def __init__(self, writer: _Writer, calls: dict[int, list[str]]):
        self.w, self.calls = writer, calls
        self.rows: list[dict[str, Any]] = []
        self.pending: list[tuple[str, ast.stmt]] = []  # simple assignments in a row become one step

    def build(self, body: list[ast.stmt]) -> tuple[list[dict[str, Any]], int]:
        self.block(body, 0)
        return self.rows[:MAX_STEPS], max(len(self.rows) - MAX_STEPS, 0)

    def add(self, text: str, depth: int, node: ast.AST, *parts: ast.AST | None) -> None:
        """`parts` are the nodes this step covers, to link the project functions it calls."""
        row: dict[str, Any] = {"text": text, "depth": depth, "line": node.lineno}
        lines = sorted({
            n.lineno for part in parts if part is not None for n in ast.walk(part) if isinstance(n, ast.Call)
        })
        if keys := list(dict.fromkeys(k for line in lines for k in self.calls.get(line, ()))):
            row["calls"] = keys
        self.rows.append(row)

    def block(self, body: list[ast.stmt], depth: int) -> None:
        if depth >= MAX_DEPTH:
            count = sum(isinstance(n, ast.stmt) for n in _own_nodes(body))
            self.add(f"Do {_plural(count, 'more step')} nested deeper", depth, body[0], *body)
            return
        for stmt in body:
            if names := self._simple_names(stmt):
                self.pending.extend((name, stmt) for name in names)
                continue
            self._flush(depth)
            handler = getattr(self, f"_{type(stmt).__name__.lower().removeprefix('async')}", None)
            if handler:
                handler(stmt, depth)
        self._flush(depth)

    def _simple_names(self, stmt: ast.stmt) -> list[str]:
        """Names set by a plain `x = 0`, `x = []` or `x = y`: nothing worth a step of its own."""
        targets = stmt.targets if isinstance(stmt, ast.Assign) else [stmt.target] if isinstance(stmt, ast.AnnAssign) else []
        value = getattr(stmt, "value", None)
        if not targets or not all(isinstance(t, ast.Name) for t in targets):
            return []
        plain = value is None or isinstance(value, (ast.Constant, ast.Name, ast.Attribute)) or (
            isinstance(value, (ast.List, ast.Dict, ast.Set, ast.Tuple))
            and not any(isinstance(n, ast.Call) for n in ast.walk(value))
        ) or (isinstance(value, ast.Call) and not value.args and not value.keywords
              and _call_name(value) in ("list", "dict", "set"))
        return [t.id for t in targets] if plain else []

    def _assignment(self, name: str, stmt: ast.stmt) -> str:
        value = getattr(stmt, "value", None)
        short = value is not None and self.w.code(value, 30)
        return f"{name} = {short.strip('`')}" if short else name

    def _flush(self, depth: int) -> None:
        if self.pending:
            shown = dict.fromkeys(self._assignment(name, stmt) for name, stmt in self.pending)
            self.add(f"Start with {_names(list(shown))}", depth, self.pending[0][1])
            self.pending = []

    # -- decisions and loops --

    def _if(self, stmt: ast.If, depth: int, word: str = "If") -> None:
        cond = self.w.condition(stmt.test)
        if len(stmt.body) == 1 and (ending := self._ending(stmt.body[0])):
            self.add(f"{word} {cond}, {ending}", depth, stmt, stmt.test, *_linked(stmt.body[0]))
        else:
            self.add(f"{word} {cond}:", depth, stmt, stmt.test)
            self.block(stmt.body, depth + 1)
        if len(stmt.orelse) == 1 and isinstance(stmt.orelse[0], ast.If):
            self._if(stmt.orelse[0], depth, "Otherwise, if")
        elif stmt.orelse:
            if len(stmt.orelse) == 1 and (ending := self._ending(stmt.orelse[0])):
                self.add(f"Otherwise, {ending}", depth, stmt.orelse[0], *_linked(stmt.orelse[0]))
            else:
                self.add("Otherwise:", depth, stmt.orelse[0])
                self.block(stmt.orelse, depth + 1)

    def _ending(self, stmt: ast.stmt) -> str | None:
        """A statement that leaves the current path, to go on the same line as its condition."""
        if isinstance(stmt, ast.Return):
            return self._return_text(stmt)
        if isinstance(stmt, ast.Raise):
            return self._raise_text(stmt)
        if isinstance(stmt, ast.Continue):
            return "skip to the next one"
        if isinstance(stmt, ast.Break):
            return "stop the loop"
        return None

    def _for(self, stmt: ast.For, depth: int) -> None:
        target = self.w.code(stmt.target) or "item"
        self.add(f"For each {target} in {self.w.value(stmt.iter)}:", depth, stmt, stmt.iter)
        self.block(stmt.body, depth + 1)
        self._after_loop(stmt, depth)

    def _while(self, stmt: ast.While, depth: int) -> None:
        forever = isinstance(stmt.test, ast.Constant) and stmt.test.value
        text = "Repeat until something below stops it:" if forever else (
            f"Repeat while {self.w.condition(stmt.test)}:"
        )
        self.add(text, depth, stmt, stmt.test)
        self.block(stmt.body, depth + 1)
        self._after_loop(stmt, depth)

    def _after_loop(self, stmt: ast.For | ast.While, depth: int) -> None:
        if stmt.orelse:
            self.add("If the loop was not stopped early:", depth, stmt.orelse[0])
            self.block(stmt.orelse, depth + 1)

    def _match(self, stmt: ast.Match, depth: int) -> None:
        self.add(f"Choose by {self.w.value(stmt.subject)}:", depth, stmt, stmt.subject)
        for case in stmt.cases:
            default = isinstance(case.pattern, ast.MatchAs) and case.pattern.pattern is None
            if default and not case.guard:
                text = "In any other case:"
            else:
                pattern = self.w.code(case.pattern) or "another pattern"
                guard = f" and {self.w.condition(case.guard)}" if case.guard else ""
                text = f"When it is {pattern}{guard}:"
            self.add(text, depth + 1, case.body[0], case.guard)
            self.block(case.body, depth + 2)

    def _with(self, stmt: ast.With, depth: int) -> None:
        parts = []
        for item in stmt.items:
            what = self.w.call(item.context_expr) if isinstance(item.context_expr, ast.Call) else (
                self.w.value(item.context_expr)
            )
            name = item.optional_vars and self.w.code(item.optional_vars)
            parts.append(f"{what} as {name}" if name else what)
        self.add(f"Using {' and '.join(parts)}:", depth, stmt, *(i.context_expr for i in stmt.items))
        self.block(stmt.body, depth + 1)

    def _try(self, stmt: ast.Try, depth: int) -> None:
        self.add("Try to:", depth, stmt)
        self.block(stmt.body, depth + 1)
        for handler in stmt.handlers:
            what = _error_names(handler.type)
            self.add(f"If {what} happens:", depth, handler)
            before = len(self.rows)
            self.block(handler.body, depth + 1)
            if len(self.rows) == before:
                self.rows[-1]["text"] = f"If {what} happens, ignore it"
        if stmt.orelse:
            self.add("If nothing went wrong:", depth, stmt.orelse[0])
            self.block(stmt.orelse, depth + 1)
        if stmt.finalbody:
            self.add("In every case, at the end:", depth, stmt.finalbody[0])
            self.block(stmt.finalbody, depth + 1)

    _trystar = _try

    # -- single steps --

    def _return_text(self, stmt: ast.Return) -> str:
        empty = stmt.value is None or (isinstance(stmt.value, ast.Constant) and stmt.value.value is None)
        return "return nothing" if empty else f"return {self.w.value(stmt.value)}"

    def _raise_text(self, stmt: ast.Raise) -> str:
        return f"stop with {_error_names(stmt.exc)}" if stmt.exc else "pass the error on"

    def _return(self, stmt: ast.Return, depth: int) -> None:
        self.add(_upper(self._return_text(stmt)), depth, stmt, stmt)

    def _raise(self, stmt: ast.Raise, depth: int) -> None:
        self.add(_upper(self._raise_text(stmt)), depth, stmt)

    def _continue(self, stmt: ast.Continue, depth: int) -> None:
        self.add("Skip to the next one", depth, stmt)

    def _break(self, stmt: ast.Break, depth: int) -> None:
        self.add("Stop the loop", depth, stmt)

    def _assign(self, stmt: ast.Assign, depth: int) -> None:
        self._set([self.w.code(t) for t in stmt.targets], stmt, depth)

    def _annassign(self, stmt: ast.AnnAssign, depth: int) -> None:
        if stmt.value is not None:
            self._set([self.w.code(stmt.target)], stmt, depth)

    def _set(self, targets: list[str | None], stmt: ast.Assign | ast.AnnAssign, depth: int) -> None:
        target = " and ".join(t or "a value" for t in targets)
        self.add(f"Set {target} to {self.w.value(stmt.value)}", depth, stmt, stmt)

    def _augassign(self, stmt: ast.AugAssign, depth: int) -> None:
        target, value = self.w.code(stmt.target) or "a value", self.w.value(stmt.value)
        text = {
            ast.Add: f"Add {value} to {target}",
            ast.Sub: f"Subtract {value} from {target}",
            ast.Mult: f"Multiply {target} by {value}",
            ast.Div: f"Divide {target} by {value}",
        }.get(type(stmt.op), f"Update {target} with {value}")
        self.add(text, depth, stmt, stmt)

    def _expr(self, stmt: ast.Expr, depth: int) -> None:
        value = stmt.value.value if isinstance(stmt.value, ast.Await) else stmt.value
        if isinstance(value, ast.Constant):  # docstring or `...`
            return
        if isinstance(value, ast.Yield):
            what = self.w.value(value.value) if value.value else "control back to the caller"
            self.add(f"Hand out {what}", depth, stmt, stmt)
        elif isinstance(value, ast.YieldFrom):
            self.add(f"Hand out every item of {self.w.value(value.value)}", depth, stmt, stmt)
        elif isinstance(value, ast.Call):
            self.add(self._call_text(value), depth, stmt, stmt)
        else:
            self.add(f"Evaluate {self.w.value(value)}", depth, stmt, stmt)

    def _call_text(self, node: ast.Call) -> str:
        owner, _, method = _call_name(node).rpartition(".")
        if not owner and method == "print":
            return "Print a message"
        if method in _LOG_METHODS and owner.rpartition(".")[2].lower().strip("_") in _LOGGERS:
            return "Write a log message"
        if len(node.args) == 1 and isinstance(node.func, ast.Attribute):
            target = self.w.code(node.func.value)
            if target and method in ("append", "add"):
                return f"Add {self.w.value(node.args[0])} to {target}"
        return f"Call {self.w.call(node)}"

    def _assert(self, stmt: ast.Assert, depth: int) -> None:
        self.add(f"Check that {self.w.condition(stmt.test)}", depth, stmt, stmt.test)

    def _delete(self, stmt: ast.Delete, depth: int) -> None:
        names = " and ".join(self.w.code(t) or "a value" for t in stmt.targets)
        self.add(f"Remove {names}", depth, stmt)

    def _functiondef(self, stmt: ast.FunctionDef, depth: int) -> None:
        self.add(f"Define the helper `{stmt.name}`", depth, stmt)

    def _classdef(self, stmt: ast.ClassDef, depth: int) -> None:
        self.add(f"Define the class `{stmt.name}`", depth, stmt)


_LOG_METHODS = {"debug", "info", "warning", "warn", "error", "exception", "critical", "log"}
_LOGGERS = {"log", "logger", "logging"}


def _linked(stmt: ast.stmt) -> tuple[ast.stmt, ...]:
    """The error class of a raise is already named in the step, so it needs no link."""
    return () if isinstance(stmt, ast.Raise) else (stmt,)


def _upper(text: str) -> str:
    return text[:1].upper() + text[1:]


def _error_names(node: ast.AST | None) -> str:
    """The error type(s) of a raise or an except, without the message (it can hold data)."""
    if node is None:
        return "any error"
    if isinstance(node, ast.Tuple):
        return " or ".join(_error_names(e) for e in node.elts)
    if isinstance(node, ast.Call):
        name = _call_name(node)
        # The HTTP status tells several errors of one type apart, and is never private data.
        status = next((k.value for k in node.keywords if k.arg == "status_code"), None)
        if isinstance(status, ast.Constant) and status.value in range(100, 600):
            name += f" {status.value}"
        elif isinstance(status, ast.Attribute):  # status.HTTP_404_NOT_FOUND
            name += f" {status.attr}"
    else:
        name = ast.unparse(node) if isinstance(node, (ast.Name, ast.Attribute)) else ""
    return f"`{name}`" if name else "an error"


# ---- what a function touches outside itself ----

_EFFECT_PREFIXES = (
    (("subprocess.", "os.system", "os.popen", "asyncio.create_subprocess"), "Runs another program"),
    (("requests.", "httpx.", "urllib.request.", "urllib3.", "aiohttp.", "socket.", "smtplib.", "http.client."),
     "Uses the network"),
    (("sqlite3.", "psycopg", "pymysql.", "sqlalchemy.", "pymongo.", "redis."), "Uses a database"),
    (("os.environ", "os.getenv", "os.putenv"), "Reads environment variables"),
    (("os.remove", "os.unlink", "os.rmdir", "shutil.rmtree"), "Deletes files"),
    (("os.mkdir", "os.makedirs", "os.rename", "os.replace", "shutil.copy", "shutil.move"), "Writes files"),
    (("os.walk", "os.listdir", "os.scandir", "glob."), "Lists folders"),
)
# Method names that can only mean one thing, whatever object they are called on.
_EFFECT_METHODS = {
    "read_text": "Reads files", "read_bytes": "Reads files",
    "write_text": "Writes files", "write_bytes": "Writes files",
    "executemany": "Uses a database", "executescript": "Uses a database",
}


def _effects(nodes: list[ast.AST], targets: dict[tuple[int, str], str], is_init: bool) -> list[str]:
    found: dict[str, None] = {}
    changed: dict[str, None] = {}
    for node in nodes:
        if isinstance(node, ast.Call):
            name = _call_name(node)
            full = targets.get((node.lineno, name), name)
            if name in ("open", "io.open") or full == "io.open":
                found["Writes files" if _opens_to_write(node) else "Reads files"] = None
            elif name == "print":
                found["Prints to the screen"] = None
            elif name == "input":
                found["Asks the user for input"] = None
            elif effect := _EFFECT_METHODS.get(name.rpartition(".")[2]):
                found[effect] = None
            for prefixes, effect in _EFFECT_PREFIXES:
                if full.startswith(prefixes):
                    found[effect] = None
        elif isinstance(node, ast.Subscript) and ast.unparse(node.value) == "os.environ":
            writes = isinstance(node.ctx, (ast.Store, ast.Del))
            found["Changes environment variables" if writes else "Reads environment variables"] = None
        elif isinstance(node, ast.Global):
            found[f"Changes the module variable {_names(node.names)}"] = None
        elif isinstance(node, ast.Attribute) and isinstance(node.ctx, (ast.Store, ast.Del)):
            if isinstance(node.value, ast.Name) and node.value.id == "self":
                changed[f"self.{node.attr}"] = None
    if changed and not is_init:
        found[f"Changes {_names(list(changed))}"] = None
    return list(found)


def _opens_to_write(node: ast.Call) -> bool:
    mode = node.args[1] if len(node.args) > 1 else next((k.value for k in node.keywords if k.arg == "mode"), None)
    return isinstance(mode, ast.Constant) and isinstance(mode.value, str) and bool(set(mode.value) & set("wax+"))


def _raises(nodes: list[ast.AST], writer: _Writer) -> list[dict[str, str]]:
    """Errors the function raises itself, with the condition when it is directly inside an `if`."""
    when: dict[int, str] = {}
    for node in nodes:
        if isinstance(node, ast.If):
            for stmt in node.body:
                when[id(stmt)] = writer.condition(node.test)
        elif isinstance(node, ast.ExceptHandler):
            for stmt in node.body:
                when[id(stmt)] = f"{_error_names(node.type)} happens"
    rows: dict[tuple[str, str], None] = {}
    for node in nodes:
        if isinstance(node, ast.Raise) and node.exc is not None:
            rows[(_error_names(node.exc).strip("`"), when.get(id(node), ""))] = None
    return [{"type": t, **({"when": w} if w else {})} for t, w in rows]


def _results(nodes: list[ast.AST], writer: _Writer) -> list[str]:
    """The different things a function can give back."""
    rows: dict[str, None] = {}
    values = 0
    for node in nodes:
        if isinstance(node, (ast.Yield, ast.YieldFrom)) and node.value is not None:
            each = "every item of " if isinstance(node, ast.YieldFrom) else ""
            rows[f"One at a time: {each}{writer.value(node.value)}"] = None
            values += 1
        elif isinstance(node, ast.Return):
            if node.value is None or (isinstance(node.value, ast.Constant) and node.value.value is None):
                rows["nothing (`None`)"] = None
            else:
                rows[writer.value(node.value)] = None
                values += 1
    return [_upper(r) for r in rows] if values else []


# ---- one-line summaries from names ----

_VERBS = {
    "add": "Adds", "analyze": "Analyzes", "apply": "Applies", "build": "Builds", "calculate": "Calculates",
    "check": "Checks", "clean": "Cleans", "clear": "Clears", "close": "Closes", "collect": "Collects",
    "compare": "Compares", "compute": "Computes", "configure": "Configures", "connect": "Connects",
    "convert": "Converts", "copy": "Copies", "count": "Counts", "create": "Creates", "decode": "Decodes",
    "delete": "Deletes", "disable": "Disables", "download": "Downloads", "enable": "Enables",
    "encode": "Encodes", "ensure": "Ensures", "execute": "Executes", "export": "Exports",
    "extract": "Extracts", "fetch": "Fetches", "filter": "Filters", "find": "Finds", "format": "Formats",
    "generate": "Generates", "get": "Gets", "handle": "Handles", "import": "Imports", "init": "Sets up",
    "initialize": "Sets up", "insert": "Inserts", "list": "Lists", "load": "Loads", "log": "Logs",
    "make": "Makes", "merge": "Merges", "normalize": "Normalizes", "open": "Opens", "parse": "Parses",
    "prepare": "Prepares", "print": "Prints", "process": "Processes", "read": "Reads",
    "refresh": "Refreshes", "register": "Registers", "remove": "Removes", "render": "Renders",
    "replace": "Replaces", "require": "Requires", "reset": "Resets", "resolve": "Resolves", "run": "Runs",
    "save": "Saves", "search": "Searches", "select": "Selects", "send": "Sends", "set": "Sets",
    "setup": "Sets up", "show": "Shows", "sort": "Sorts", "split": "Splits", "start": "Starts",
    "stop": "Stops", "store": "Stores", "submit": "Submits", "summarize": "Summarizes",
    "test": "Tests", "update": "Updates", "upload": "Uploads", "validate": "Validates",
    "verify": "Verifies", "visit": "Visits", "wait": "Waits for", "walk": "Walks through",
    "write": "Writes",
}
_QUESTIONS = {"is", "has", "can", "should", "are", "was", "needs"}
_SPECIAL_METHODS = {
    "__init__": "Sets up a new `{cls}`", "__call__": "Runs when a `{cls}` is called like a function",
    "__enter__": "Runs when a `with` block using `{cls}` starts",
    "__exit__": "Runs when a `with` block using `{cls}` ends",
    "__aenter__": "Runs when an `async with` block using `{cls}` starts",
    "__aexit__": "Runs when an `async with` block using `{cls}` ends",
    "__repr__": "Gives a text version of the `{cls}` for debugging",
    "__str__": "Gives a readable text version of the `{cls}`",
    "__len__": "Tells how many items the `{cls}` has", "__iter__": "Lets you loop over the `{cls}`",
    "__next__": "Gives the next item of a loop", "__getitem__": "Runs for `obj[key]`",
    "__setitem__": "Runs for `obj[key] = value`", "__contains__": "Runs for `item in obj`",
    "__eq__": "Decides when two `{cls}` objects are equal", "__hash__": "Lets a `{cls}` be a dictionary key",
    "__getattr__": "Runs when an attribute is not found", "__post_init__": "Runs right after `{cls}` is created",
}


def _words(name: str) -> list[str]:
    """`get_userName2` -> ["get", "user", "name2"]."""
    spaced = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", name.replace("_", " "))
    return [w if w.isupper() and len(w) > 1 else w.lower() for w in spaced.split()]


def _from_name(name: str, owner: str, first_param: str | None) -> str | None:
    """What the name says, or None when it does not start with a known verb."""
    if name in _SPECIAL_METHODS:
        return _SPECIAL_METHODS[name].format(cls=owner)
    words = _words(name)
    if not words:
        return None
    first, rest = words[0].lower(), " ".join(words[1:])
    if first in _QUESTIONS and rest:
        subject = "it" if owner else f"`{first_param}`" if first_param else "this"
        return f"Tells whether {subject} {first} {rest}"
    if first in ("to", "as") and rest:
        return f"Converts to {rest}"
    if first == "from" and rest:
        return f"Creates one from {rest}"
    if first == "on" and rest:
        return f"Runs on {rest}"
    if verb := _VERBS.get(first):
        if rest:
            return f"{verb} {rest}"
        subject = f"`{first_param}`" if first_param else f"the `{owner}`" if owner else None
        return f"{verb} {subject}" if subject else None
    return None


def _function_summary(
    func: ast.AST, owner: str, params: list[dict], results: list[str], effects: list[str], called: list[str]
) -> str:
    body = [s for s in func.body if not isinstance(s, ast.Pass) and not _is_constant_line(s)]
    if not body:
        return "Has no code of its own: only declares the name and inputs"
    if isinstance(body[0], ast.Raise) and _error_names(body[0].exc) == "`NotImplementedError`":
        return "Meant to be filled in by a subclass"
    if text := _from_name(func.name, owner, _only_name(params)):
        return text
    decorators = {ast.unparse(d).rpartition(".")[2] for d in func.decorator_list}
    what = " ".join(_words(func.name)) or func.name
    if decorators & {"property", "cached_property"}:
        return f"The {what} of the `{owner}`"
    # Only a result that says more than a variable name is worth repeating.
    if len(results) == 1 and not re.fullmatch(r"`\w+`", results[0]):
        text = results[0]
        return f"Gives back {text if text.startswith('`') else text[0].lower() + text[1:]}"
    if results:
        return f"Works out the {what}"
    if effects:
        return effects[0]
    if called:
        return f"Calls {_names(called, 3)}"
    return f"Helper for {what}"


def _only_name(params: list[dict]) -> str | None:
    """The input a name like `load(path)` is about; with several inputs that would be a guess."""
    return params[0]["name"].strip("*") if len(params) == 1 else None


def _is_constant_line(stmt: ast.stmt) -> bool:
    return isinstance(stmt, ast.Expr) and isinstance(stmt.value, ast.Constant)


# ---- the author's notes ----

_SECTION = re.compile(r"^(args|arguments|parameters|params)\s*:?\s*$", re.I)
_ANY_SECTION = re.compile(r"^[A-Z][A-Za-z ]+:?\s*$")
_GOOGLE_PARAM = re.compile(r"^\*{0,2}(\w+)\s*(?:\([^)]*\))?\s*:\s+(.+)$")
_REST_PARAM = re.compile(r"^:param\s+(?:[^:]*\s)?\*{0,2}(\w+)\s*:\s*(.+)$")


def _documented_params(docstring: str | None) -> dict[str, str]:
    """Parameter descriptions from Google (`x: text`) or reST (`:param x: text`) docstrings."""
    about: dict[str, str] = {}
    inside = False
    for line in (docstring or "").splitlines():
        text = line.strip()
        if rest := _REST_PARAM.match(text):
            about[rest[1]] = rest[2]
        elif _SECTION.match(text):
            inside = True
        elif inside and (not line.startswith(" ") and text) and _ANY_SECTION.match(text):
            inside = False
        elif inside and (google := _GOOGLE_PARAM.match(text)):
            about[google[1]] = google[2]
    return {name: doc_summary(text) or "" for name, text in about.items()}


def _annotation(node: ast.AST) -> str:
    """`"Service"` in quotes is the same type as `Service`."""
    quoted = isinstance(node, ast.Constant) and isinstance(node.value, str)
    return node.value if quoted else ast.unparse(node)


def _params(func: ast.AST, writer: _Writer) -> list[dict[str, Any]]:
    args = func.args
    positional = [*args.posonlyargs, *args.args]
    defaults = [None] * (len(positional) - len(args.defaults)) + list(args.defaults)
    pairs = [(a, d is not None, "") for a, d in zip(positional, defaults)]
    if args.vararg:
        pairs.append((args.vararg, True, "*"))
    pairs += [(a, d is not None, "") for a, d in zip(args.kwonlyargs, args.kw_defaults)]
    if args.kwarg:
        pairs.append((args.kwarg, True, "**"))
    # Parameter descriptions are source text, so they follow the same rule as literals.
    about = _documented_params(ast.get_docstring(func)) if writer.keep_text else {}
    rows = []
    for i, (arg, optional, stars) in enumerate(pairs):
        if i == 0 and arg.arg in ("self", "cls"):
            continue
        row: dict[str, Any] = {"name": stars + arg.arg}
        if arg.annotation is not None:
            row["type"] = _annotation(arg.annotation)
        if optional:
            row["optional"] = True
        if about.get(arg.arg):
            row["about"] = about[arg.arg]
        rows.append(row)
    return rows


# ---- functions, classes, modules ----


def _summary(node: ast.AST, derived: str) -> dict[str, str]:
    """The author's first paragraph when there is one, else what the code suggests."""
    if written := doc_summary(ast.get_docstring(node)):
        return {"summary": written, "source": "notes"}
    return {"summary": derived, "source": "code"}


def _links(scope) -> dict[int, list[str]]:
    """Line -> keys of the project functions and classes called there."""
    links: dict[int, list[str]] = {}
    for call in scope.calls if scope else ():
        if call.status in ("local", "internal") and call.target:
            links.setdefault(call.line, []).append(call.instantiates or call.target)
    return links


def _function(func: ast.AST, owner: str, info, writer: _Writer) -> dict[str, Any]:
    links = _links(info)
    targets: dict[tuple[int, str], str] = {}
    for call in info.calls if info else ():
        if call.status == "external" and call.target:
            targets[(call.line, call.name)] = call.target
    nodes = list(_own_nodes(func.body))
    results = _results(nodes, writer)
    effects = _effects(nodes, targets, func.name in ("__init__", "__post_init__"))
    params = _params(func, writer)
    called = list(dict.fromkeys(key.rpartition(".")[2] for keys in links.values() for key in keys))
    steps, hidden = _Steps(writer, links).build(func.body)
    doc = {
        **_summary(func, _function_summary(func, owner, params, results, effects, called)),
        "params": params,
        "returns": results,
        "raises": _raises(nodes, writer),
        "effects": effects,
        "steps": steps,
        "more_steps": hidden,
    }
    return {k: v for k, v in doc.items() if v}


def _attributes(node: ast.ClassDef) -> list[dict[str, str]]:
    """Class-level fields and everything `__init__` stores on self, with the type when declared."""
    found: dict[str, dict[str, str]] = {}

    def add(name: str, annotation: ast.AST | None) -> None:
        row = found.setdefault(name, {"name": name})
        if annotation is not None:
            row.setdefault("type", _annotation(annotation))

    for stmt in node.body:
        if isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name):
            add(stmt.target.id, stmt.annotation)
        elif isinstance(stmt, ast.Assign):
            for target in stmt.targets:
                if isinstance(target, ast.Name) and not target.id.startswith("__"):
                    add(target.id, None)
    init = next((s for s in node.body if isinstance(s, _FUNCS) and s.name == "__init__"), None)
    if init is None:
        return list(found.values())
    types = {a.arg: a.annotation for a in (*init.args.args, *init.args.kwonlyargs)}
    for child in _own_nodes(init.body):
        if isinstance(child, ast.Attribute) and isinstance(child.ctx, ast.Store):
            if isinstance(child.value, ast.Name) and child.value.id == "self":
                add(child.attr, None)
        if isinstance(child, ast.Assign) and isinstance(child.value, ast.Name):
            for target in child.targets:  # self.path = path, where path: str
                if isinstance(target, ast.Attribute) and ast.unparse(target.value) == "self":
                    add(target.attr, types.get(child.value.id))
        elif isinstance(child, ast.AnnAssign) and isinstance(child.target, ast.Attribute):
            if ast.unparse(child.target.value) == "self":
                add(child.target.attr, child.annotation)
    return list(found.values())


def _class(node: ast.ClassDef) -> dict[str, Any]:
    attributes = _attributes(node)
    names = [a["name"] for a in attributes]
    methods = [s.name for s in node.body if isinstance(s, _FUNCS)]
    public = [m for m in methods if not m.startswith("_")]
    bases = [ast.unparse(b).rpartition(".")[2] for b in node.bases]
    if any(b.endswith(("Error", "Exception", "Warning")) for b in bases):
        derived = f"An error type, a kind of `{next(b for b in bases if b.endswith(('Error', 'Exception', 'Warning')))}`"
    elif any(b in ("Enum", "IntEnum", "StrEnum", "Flag", "IntFlag") for b in bases):
        derived = f"A fixed set of choices: {_names(names)}" if names else "A fixed set of choices"
    elif names and not public:
        derived = f"Holds data: {_names(names)}"
    elif public:
        derived = f"Offers {_names(public, 4)}" + (f", working on {_names(names, 3)}" if names else "")
    elif bases:
        derived = f"A kind of {_names(bases)}"
    else:
        derived = "A class without public methods"
    doc = {**_summary(node, derived), "attributes": attributes}
    return {k: v for k, v in doc.items() if v}


def _module(tree: ast.Module, module, writer: _Writer) -> dict[str, Any]:
    classes = [s.name for s in tree.body if isinstance(s, ast.ClassDef)]
    functions = [s.name for s in tree.body if isinstance(s, _FUNCS)]
    public = [f for f in functions if not f.startswith("_")]
    constants = [
        t.id
        for s in tree.body
        if isinstance(s, (ast.Assign, ast.AnnAssign))
        for t in (s.targets if isinstance(s, ast.Assign) else [s.target])
        if isinstance(t, ast.Name) and t.id.isupper()
    ]
    imports = any(isinstance(s, (ast.Import, ast.ImportFrom)) for s in tree.body)
    parts = []
    if classes:
        parts.append(f"the {'class' if len(classes) == 1 else 'classes'} {_names(classes, 4)}")
    if shown := public or functions:
        parts.append(f"the {'function' if len(shown) == 1 else 'functions'} {_names(shown, 4)}")
    if parts:
        derived = f"Defines {' and '.join(parts)}"
    elif constants:
        derived = f"Holds settings and constants: {_names(constants, 4)}"
    elif module.is_package:
        derived = "Makes names from its files available to the rest of the project" if imports else (
            "Marks this folder as a package"
        )
    elif tree.body:
        derived = "A script: its code runs from top to bottom"
    else:
        derived = "An empty file"
    # What happens when the file itself is run: the `__main__` block, or all of a plain script.
    guards = [s for s in tree.body if cm._is_main_guard(s)]
    scope, body = module.main_block, [stmt for g in guards for stmt in g.body]
    if not guards and not classes and not functions and not module.is_package:
        scope = module.module_scope
        body = [s for s in tree.body if not isinstance(s, (ast.Import, ast.ImportFrom))]
        if all(isinstance(s, (ast.Assign, ast.AnnAssign)) or _is_constant_line(s) for s in body):
            body = []
    steps, hidden = _Steps(writer, _links(scope)).build(body)
    doc = {**_summary(tree, derived), "constants": constants, "steps": steps, "more_steps": hidden}
    return {k: v for k, v in doc.items() if v}


def explain_module(
    root: str, module, max_bytes: int, keep_text: bool
) -> dict[tuple[str, int], dict[str, Any]]:
    """(qualified name, line) -> documentation; the module itself is ("", 1)."""
    scratch = cm.ModuleInfo(path=module.path)  # _read_tree records errors on the object it gets
    tree, _ = cm._read_tree(os.path.join(root, module.path), module.path, scratch, max_bytes)
    if tree is None:
        return {}
    writer = _Writer(keep_text)
    infos = {(f.qualified_name, f.line): f for f in module.functions}
    docs: dict[tuple[str, int], dict[str, Any]] = {("", 1): _module(tree, module, writer)}
    stack: list[tuple[ast.AST, str, str]] = [(tree, "", "")]  # node, name prefix, enclosing class
    while stack:
        node, prefix, owner = stack.pop()
        for child in ast.iter_child_nodes(node):
            if isinstance(child, ast.ClassDef):
                docs[(f"{prefix}{child.name}", child.lineno)] = _class(child)
                stack.append((child, f"{prefix}{child.name}.", child.name))
            elif isinstance(child, _FUNCS):
                key = (f"{prefix}{child.name}", child.lineno)
                docs[key] = _function(child, owner, infos.get(key), writer)
                stack.append((child, f"{prefix}{child.name}.", ""))
            else:
                stack.append((child, prefix, owner))
    return docs
