"""Algorithm basic_algo_3: basic_algo_2 plus documentation for every module, class and function.

Each symbol gets `details["doc"]`: what it does, its steps in order, inputs, results, errors and
side effects, in plain language (see `_explain.py`). Everything else is the same as basic_algo_2.
"""

from __future__ import annotations

from typing import Any

from ..engine import FileOut, register
from ..engine._db_common import is_local_mode
from ._explain import explain_module
from .basic_algo_2 import BasicAlgo2, _Mapper


class _DocMapper(_Mapper):
    """Adds the documentation while the symbols are built."""

    def __init__(self, root: str, result, max_bytes: int):
        super().__init__(root, result, max_bytes)
        # Cloud storage never gets source text, so texts and numbers from the code stay out of it.
        self.keep_text = is_local_mode()
        self.docs: dict[tuple[str, int], dict[str, Any]] = {}
        self.module_name = ""

    def build_files(self) -> list[FileOut]:
        files = super().build_files()
        for file in files:  # every key is known only now
            for symbol in file.symbols:
                for step in (symbol.details or {}).get("doc", {}).get("steps", ()):
                    if "calls" in step:
                        step["calls"] = [k for k in step["calls"] if k in self.keys]
                        if not step["calls"]:
                            del step["calls"]
        return files

    def _file(self, m) -> FileOut:
        self.module_name = m.module_name
        self.docs = {} if m.error else explain_module(self.root, m, self.max_bytes, self.keep_text)
        return super()._file(m)

    def _add(self, file: FileOut, key: str, **fields) -> None:
        name = key[len(self.module_name) + 1 :]
        if doc := self.docs.get((name, fields["start_line"])):
            fields["details"] = {**(fields.get("details") or {}), "doc": doc}
        super()._add(file, key, **fields)

    def build_summary(self, files, edges, findings) -> dict[str, Any]:
        summary = super().build_summary(files, edges, findings)
        docs = {s.stable_key: s.details["doc"] for f in files for s in f.symbols if s.details and "doc" in s.details}
        for item in summary["dossier"]["reading_order"]:
            if not item["summary"] and item["module"] in docs:
                item["summary"] = docs[item["module"]]["summary"]
        return summary


@register
class BasicAlgo3(BasicAlgo2):
    name = "basic_algo_3"
    version = "3.0"
    mapper = _DocMapper
