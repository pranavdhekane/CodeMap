"""Tests for basic_algo_3: the documentation it adds to basic_algo_2."""

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from backend.core import analyzers  # noqa: F401  (registers the algorithms)
from backend.core.engine import AlgorithmInput, get_algorithm

FIXTURES = Path(__file__).resolve().parents[2] / "Main_Algo_draft" / "tests" / "fixtures"

SOURCE = '''\
"""Orders of the shop."""
import os
import sqlite3

LIMIT = 98765


class OrderError(Exception):
    pass


class Order:
    """One order.

    Second paragraph.
    """

    def __init__(self, items: list, owner: "User" = None):
        self.items = items
        self.owner = owner

    def is_empty(self):
        return not self.items

    def add_item(self, item, count=1):
        """Add an item.

        Args:
            item: What to add.
            count (int): How many.
        """
        if count > 98765:
            raise OrderError("secret-message")
        elif count == 0:
            return None
        for _ in range(count):
            self.items.append(item)
        return total(self.items)


def total(items):
    result = 0
    for item in items:
        if item.kind == "secret-kind":
            continue
        result += price(item)
    return result


def price(item):
    try:
        with open("secret-path", "w") as handle:
            handle.write(os.environ["secret-name"])
    except OSError:
        pass
    finally:
        print("secret-text")
    return sqlite3.connect("secret-db").execute(f"secret-sql {item}")


def later():
    raise NotImplementedError


if __name__ == "__main__":
    total([])
'''


def document(files: dict[str, str] | None = None, path=None, local=True):
    env = {"RUN_LOCAL": "true" if local else "", "CODEMAP_MODE": ""}
    with tempfile.TemporaryDirectory() as folder, mock.patch.dict(os.environ, env):
        for name, text in (files or {}).items():
            Path(folder, name).write_text(text, encoding="utf-8")
        output = get_algorithm("basic_algo_3").run(AlgorithmInput(project_path=str(path or folder)))
    return output, {s.stable_key: (s.details or {}).get("doc") for f in output.files for s in f.symbols}


class DocumentationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.output, cls.docs = document({"shop.py": SOURCE})

    def steps(self, key):
        return [("  " * s["depth"]) + s["text"] for s in self.docs[key]["steps"]]

    def test_every_symbol_is_documented(self):
        self.assertTrue(all(doc and doc["summary"] for doc in self.docs.values()))

    def test_notes_of_the_authors_win(self):
        self.assertEqual(self.docs["shop"]["summary"], "Orders of the shop.")
        self.assertEqual(self.docs["shop.Order"]["summary"], "One order.")
        self.assertEqual(self.docs["shop.Order"]["source"], "notes")
        self.assertEqual(self.docs["shop.total"]["source"], "code")

    def test_summaries_from_the_code(self):
        expected = {
            "shop.Order.is_empty": "Tells whether it is empty",
            "shop.Order.__init__": "Sets up a new `Order`",
            "shop.total": "Works out the total",
            "shop.OrderError": "An error type, a kind of `Exception`",
            "shop.later": "Meant to be filled in by a subclass",
        }
        self.assertEqual({k: self.docs[k]["summary"] for k in expected}, expected)

    def test_steps_follow_the_code(self):
        self.assertEqual(
            self.steps("shop.Order.add_item"),
            [
                "If `count > 98765`, stop with `OrderError`",
                "Otherwise, if `count == 0`, return nothing",
                "For each `_` in `range(count)`:",
                "  Add `item` to `self.items`",
                "Return `total(self.items)`",
            ],
        )
        self.assertEqual(
            self.steps("shop.total"),
            [
                "Start with `result = 0`",
                "For each `item` in `items`:",
                "  If `item.kind == 'secret-kind'`, skip to the next one",
                "  Add `price(item)` to `result`",
                "Return `result`",
            ],
        )
        self.assertIn("If `OSError` happens, ignore it", self.steps("shop.price"))

    def test_steps_link_to_project_functions(self):
        linked = [s["calls"] for s in self.docs["shop.total"]["steps"] if "calls" in s]
        self.assertEqual(linked, [["shop.price"]])
        self.assertEqual(self.docs["shop"]["steps"][0]["calls"], ["shop.total"])

    def test_inputs_results_errors_and_effects(self):
        doc = self.docs["shop.Order.add_item"]
        self.assertEqual(
            doc["params"],
            [
                {"name": "item", "about": "What to add."},
                {"name": "count", "optional": True, "about": "How many."},
            ],
        )
        self.assertEqual(doc["returns"], ["Nothing (`None`)", "`total(self.items)`"])
        self.assertEqual(doc["raises"], [{"type": "OrderError", "when": "`count > 98765`"}])
        self.assertEqual(
            set(self.docs["shop.price"]["effects"]),
            {"Writes files", "Reads environment variables", "Prints to the screen", "Uses a database"},
        )
        self.assertEqual(
            self.docs["shop.Order"]["attributes"],
            [{"name": "items", "type": "list"}, {"name": "owner", "type": "User"}],
        )

    def test_cloud_gets_no_text_or_numbers_from_the_code(self):
        _, docs = document({"shop.py": SOURCE}, local=False)
        text = json.dumps(docs)
        for secret in ("secret", "98765", "What to add"):
            self.assertNotIn(secret, text)
        self.assertIn("If `item.kind == '...'`, skip to the next one", text)

    def test_reading_order_is_described_without_docstrings(self):
        output, _ = document({"main.py": "def run():\n    return 1\n\nif __name__ == '__main__':\n    run()\n"})
        self.assertEqual(output.summary["dossier"]["reading_order"][0]["summary"], "Defines the function `run`")

    def test_http_errors_show_their_status(self):
        _, docs = document({"a.py": "def f(x):\n    if x:\n        raise HTTPException(status_code=404, detail='d')\n"})
        self.assertEqual(docs["a.f"]["raises"], [{"type": "HTTPException 404", "when": "`x`"}])

    def test_long_functions_are_cut_with_a_count(self):
        body = "".join(f"    call({i})\n" for i in range(60))
        _, docs = document({"a.py": f"def f(call):\n{body}"})
        self.assertEqual((len(docs["a.f"]["steps"]), docs["a.f"]["more_steps"]), (40, 20))

    def test_unusual_syntax_does_not_break_it(self):
        source = (
            "async def f(a, /, *b, c=1, **d):\n"
            "    async with a as x, c:\n        async for i, (j, k) in x:\n            yield i\n"
            "    match a:\n        case {'k': 1} if c:\n            del a[0]\n        case _:\n            assert c, 'm'\n"
            "    try:\n        x = await a()\n    except* (OSError, ValueError):\n        raise\n"
            "    while True:\n        a.b[0], c = 1, 2\n        break\n    else:\n        (lambda: 1)()\n"
            "    x: int\n    x = y = [n for n in range(9) if n]\n    def g(): ...\n    class H: pass\n"
        )
        output, docs = document({"a.py": source, "empty.py": "", "bad.py": "def ("})
        self.assertTrue(docs["a.f"]["steps"])
        self.assertEqual(docs["empty"]["summary"], "An empty file")
        self.assertIsNotNone(next(f for f in output.files if f.path == "bad.py").parse_error)

    def test_everything_else_equals_basic_algo_2(self):
        for name in ("seeded_project", "edge_project", "typed_project"):
            output, _ = document(path=FIXTURES / name)
            old = get_algorithm("basic_algo_2").run(AlgorithmInput(project_path=str(FIXTURES / name)))
            for file in output.files:
                for symbol in file.symbols:
                    symbol.details = {k: v for k, v in (symbol.details or {}).items() if k != "doc"} or None
            self.assertEqual(output.files, old.files)
            self.assertEqual(output.edges, old.edges)
            self.assertEqual(output.findings, old.findings)


if __name__ == "__main__":
    unittest.main()
