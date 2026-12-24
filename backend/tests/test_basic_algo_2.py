"""Tests for basic_algo_2, its storage in both databases, and the run diff."""

import os
import shutil
import sqlite3
import tempfile
import unittest
from collections import Counter
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

_tmp = tempfile.TemporaryDirectory()
os.environ["CODEMAP_DB"] = os.path.join(_tmp.name, "basic_algo_2_test.db")

from fastapi.testclient import TestClient  # noqa: E402

from backend.app import analysis  # noqa: E402
from backend.app.main import app  # noqa: E402
from backend.core.engine import (  # noqa: E402
    AlgorithmInput, AlgorithmOutput, EdgeOut, FileOut, SymbolOut, db, get_algorithm, run_now,
    sqlite_db, supabase_db,
)
from backend.tests.test_cloud_projects import MemoryQuery  # noqa: E402

FIXTURES = Path(__file__).resolve().parents[2] / "Main_Algo_draft" / "tests" / "fixtures"
USER_ID = "11111111-1111-4111-8111-111111111111"


def analyze(path) -> AlgorithmOutput:
    return get_algorithm("basic_algo_2").run(AlgorithmInput(project_path=str(path)))


def write_project(folder: str, files: dict[str, str]) -> str:
    for name, text in files.items():
        target = Path(folder, name)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding="utf-8")
    return folder


class OutputTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.seeded = analyze(FIXTURES / "seeded_project")
        cls.edge = analyze(FIXTURES / "edge_project")
        cls.typed = analyze(FIXTURES / "typed_project")
        cls.symbols = {s.stable_key: s for f in cls.seeded.files for s in f.symbols}

    def findings(self, output, type_):
        return [f for f in output.findings if f.type == type_]

    def edge_between(self, output, source, target):
        return next(e for e in output.edges if (e.source_key, e.target_key) == (source, target))

    def test_findings_match_what_was_seeded(self):
        self.assertEqual(
            Counter(f.type for f in self.seeded.findings),
            {
                "import_cycle": 3, "call_cycle": 3, "recursion": 2, "nested_loop": 1,
                "call_in_loop": 3, "dead_code": 9, "unused_import": 4, "missing_import": 1,
            },
        )

    def test_certainty_of_unused_imports_is_kept(self):
        found = Counter(f.certainty for f in self.findings(self.seeded, "unused_import"))
        self.assertEqual(found, {"certain": 2, "uncertain": 2})

    def test_inheritance_points_at_project_classes(self):
        for output in (self.seeded, self.edge, self.typed):
            internal = [e for e in output.edges if e.kind == "inherits" and e.resolution == "internal"]
            self.assertTrue(internal)
            self.assertTrue(all(e.target_key for e in internal))

    def test_calls_in_main_block_belong_to_the_module(self):
        self.edge_between(self.seeded, "shop.cli", "shop.cli.main")
        self.edge_between(self.edge, "app", "app.run")

    def test_inferred_calls_are_not_certain(self):
        inferred = [e for e in self.typed.edges if (e.details or {}).get("inferred")]
        self.assertTrue(inferred)
        self.assertTrue(all(e.confidence < 1 for e in inferred))

    def test_broken_file_is_reported(self):
        broken = next(f for f in self.edge.files if f.path == "broken.py")
        self.assertIn("SyntaxError", broken.parse_error)
        self.assertEqual(self.findings(self.edge, "parse_error")[0].symbol_keys, ["broken"])
        self.assertIn("legacy.py", self.edge.summary["warnings"][0])

    def test_namespace_import_is_internal(self):
        edge = next(e for e in self.edge.edges if e.target_reference == "nsdir")
        self.assertEqual(edge.resolution, "internal")

    def test_locations_and_entry_points(self):
        main = self.symbols["shop.cli.main"]
        self.assertGreater(main.start_line, 0)
        self.assertGreaterEqual(main.end_line, main.start_line)
        self.assertTrue(main.fingerprint)
        self.assertEqual([e["type"] for e in main.details["entry_points"]], ["main-function"])
        kinds = {e["type"] for s in self.symbols.values() for e in (s.details or {}).get("entry_points", [])}
        self.assertEqual(kinds, {"main-block", "main-module", "main-function", "handler", "exported", "test"})

    def test_summary(self):
        summary = self.seeded.summary
        self.assertEqual(summary["counts"]["symbols_count"], len(self.symbols))
        self.assertEqual(summary["counts"]["cycles_count"], 6)
        self.assertEqual(summary["resolution"]["percent"], 92.7)
        dossier = summary["dossier"]
        self.assertTrue(dossier["flows"] and dossier["reading_order"] and dossier["architecture"]["groups"])

    def test_reading_order_and_flows_do_not_start_in_tests(self):
        test_file = "from app import core\n\ndef check():\n    core.run()\n\nif __name__ == '__main__':\n    check()\n"
        core = "def helper():\n    pass\n\ndef run():\n    helper()\n"
        script = "from app import core\n\nif __name__ == '__main__':\n    core.run()\n"
        library = {"app/__init__.py": "", "app/core.py": core, "tests/test_core.py": test_file}
        for files, first in (({**library, "main.py": script}, "main"), (library, "app.core")):
            with tempfile.TemporaryDirectory() as folder:
                dossier = analyze(write_project(folder, files)).summary["dossier"]
            order = [item["module"] for item in dossier["reading_order"]]
            self.assertEqual(order[0], first)
            self.assertFalse([m for m in order if m.startswith("tests")])
            self.assertTrue(dossier["flows"])
            self.assertFalse([f for f in dossier["flows"] if f["id"].startswith("tests")])

    def test_blast_radius_complexity_and_signature(self):
        with tempfile.TemporaryDirectory() as folder:
            write_project(folder, {"m.py": (
                "def leaf(token='secret', *, limit: int = 3) -> int:\n"
                "    for i in range(limit):\n"
                "        if i and token or limit:\n"
                "            return i\n"
                "    return 0\n\n"
                "def middle():\n    return leaf()\n\n"
                "def top():\n    return middle()\n\n"
                "def ping(n):\n    return pong(n)\n\n"
                "def pong(n):\n    return ping(n)\n\n"
                "top()\n"
            )})
            symbols = {s.name: s for s in analyze(folder).files[0].symbols}
        # leaf is reached by middle, top and the module-level call
        self.assertEqual(symbols["leaf"].metrics["blast_radius"], 3)
        self.assertEqual(symbols["top"].metrics["blast_radius"], 1)
        self.assertEqual(symbols["ping"].metrics["blast_radius"], 1)
        # 1 + for + if + (and, or)
        self.assertEqual(symbols["leaf"].metrics["complexity"], 5)
        self.assertEqual(
            symbols["leaf"].details["signature"], "def leaf(token = ..., *, limit: int = ...) -> int"
        )
        self.assertEqual(
            [(i.role, i.name, i.type) for i in symbols["leaf"].signature],
            [("parameter", "token", None), ("parameter", "limit", "int"), ("return", "", "int")],
        )

    def test_output_is_deterministic(self):
        def stable(output):
            data = output.model_dump()
            data["summary"].pop("timings_s")
            return data

        self.assertEqual(stable(analyze(FIXTURES / "seeded_project")), stable(self.seeded))


class StorageTests(unittest.TestCase):
    """The same run must read back the same from SQLite and from Supabase."""

    def local_run(self, path):
        with mock.patch.object(db, "_use_supabase", return_value=False):
            db.init_db()
            project = db.create_project("local", None, None)
            run_id = run_now("basic_algo_2", project, {"project_path": str(path)})
            return db.get_run(run_id), db.list_runs(project)

    def use_cloud(self):
        self.tables = {}
        client = SimpleNamespace(table=lambda table: MemoryQuery(self.tables, table))
        self.enterContext(mock.patch.object(supabase_db, "_client", return_value=client))
        self.enterContext(mock.patch.object(db, "_use_supabase", return_value=True))
        db.set_user_context(USER_ID)
        self.addCleanup(db.set_user_context, None)

    def test_both_backends_agree(self):
        path = FIXTURES / "seeded_project"
        local, local_list = self.local_run(path)
        self.assertEqual(local["status"], "done")
        self.assertEqual((local["algorithm"], local["algorithm_version"]), ("basic_algo_2", "2.0"))

        self.use_cloud()
        project = db.create_project("cloud", None, None)
        # Small pages and batches, so the loops over them are exercised too.
        with mock.patch.multiple(supabase_db, _PAGE=7, _ID_CHUNK=5, _INSERT_CHUNK=6):
            run_id = run_now("basic_algo_2", project, {"project_path": str(path)})
            cloud, cloud_list = db.get_run(run_id), db.list_runs(project)

        self.assertEqual(cloud["symbols"], local["symbols"])

        def by_content(rows):
            ids = ("finding_id", "file_id", "run_id")  # the test double also returns unselected columns
            return sorted(repr(sorted((k, v) for k, v in r.items() if k not in ids)) for r in rows)

        for run in (local, cloud):
            for finding in run["findings"]:
                finding["symbols"].sort()
        self.assertEqual(by_content(cloud["files"]), by_content(local["files"]))
        self.assertEqual(by_content(cloud["edges"]), by_content(local["edges"]))
        self.assertEqual(by_content(cloud["findings"]), by_content(local["findings"]))
        self.assertEqual(cloud["summary"]["dossier"], local["summary"]["dossier"])

        for name, value in local["summary"]["counts"].items():
            self.assertEqual(local_list[0][name], value, name)
            self.assertEqual(cloud_list[0][name], value, name)
        self.assertNotIn("summary", cloud_list[0])

        with mock.patch.multiple(supabase_db, _PAGE=7, _ID_CHUNK=5, _DELETE_CHUNK=5):
            self.assertTrue(db.delete_project(project))
        self.assertFalse([t for t, rows in self.tables.items() if rows])

    def test_cloud_keeps_only_a_docstring_summary(self):
        self.use_cloud()
        with tempfile.TemporaryDirectory() as folder:
            write_project(folder, {"m.py": '"""First line.\n\nSecond paragraph."""\n'})
            run_id = run_now("basic_algo_2", db.create_project("p", None, None), {"project_path": folder})
            self.assertEqual(db.get_run(run_id)["symbols"][0]["docstring"], "First line.")
            self.assertIn("Second", self.local_run(folder)[0]["symbols"][0]["docstring"])

    def test_old_sqlite_file_is_upgraded(self):
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "old.db")
            old = sqlite3.connect(path)
            old.executescript(
                "CREATE TABLE project (project_id INTEGER PRIMARY KEY, name TEXT, description TEXT, repo_url TEXT);"
                "CREATE TABLE analysis_run (run_id INTEGER PRIMARY KEY, project_id INTEGER, commit_hash TEXT,"
                " scanned_at TEXT, status TEXT);"
                "CREATE TABLE file (file_id INTEGER PRIMARY KEY, run_id INTEGER, path TEXT, language TEXT,"
                " content_hash TEXT);"
                "INSERT INTO project VALUES (1, 'p', NULL, NULL);"
                "INSERT INTO analysis_run VALUES (1, 1, NULL, '2026-01-01', 'done');"
                "INSERT INTO file VALUES (1, 1, 'a.py', 'python', NULL);"
            )
            old.close()
            with mock.patch.dict(os.environ, {"CODEMAP_DB": path}):
                sqlite_db.init_db()
                sqlite_db.init_db()
                run = sqlite_db.get_run(1)
        self.assertEqual(run["files"][0]["path"], "a.py")
        self.assertIsNone(run["summary"])

    def test_symbols_in_any_order_get_their_parent(self):
        self.use_cloud()
        project = db.create_project("p", None, None)
        run_id = db.create_run(project, None)
        output = AlgorithmOutput(
            algorithm="x", version="1",
            files=[FileOut(path="a.py", symbols=[
                SymbolOut(stable_key="a.C.m", name="m", kind="method", parent_key="a.C"),
                SymbolOut(stable_key="a.C", name="C", kind="class", parent_key="a"),
                SymbolOut(stable_key="a", name="a", kind="module"),
            ])],
            edges=[EdgeOut(source_key="a", target_key="a.C.m", kind="calls")],
        )
        db.save_results(run_id, output)
        parents = {s["stable_key"]: s["parent_key"] for s in db.get_run(run_id)["symbols"]}
        self.assertEqual(parents, {"a": None, "a.C": "a", "a.C.m": "a.C"})


class DiffEndpointTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(mock.patch.object(db, "_use_supabase", return_value=False))
        self.enterContext(mock.patch.object(analysis, "is_local_mode", return_value=True))
        db.init_db()
        self.client = TestClient(app)
        self.folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.folder)
        self.project = db.create_project("diff", None, None)

    def scan(self, files, algorithm="basic_algo_2", project=None):
        write_project(self.folder, files)
        return run_now(algorithm, project or self.project, {"project_path": self.folder})

    def diff(self, run_id, **params):
        response = self.client.get(f"/api/runs/{run_id}/diff", params=params)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_changes_between_runs(self):
        first = self.scan({"a.py": "def f(x):\n    return x\n\ndef g():\n    return 1\n"})
        self.assertEqual(self.diff(first), {"against": None, "diff": None})
        second = self.scan({
            "a.py": "import os\n\ndef f(x, y):\n    return x\n\ndef g():\n    return 2\n",
            "b.py": "import a\n\na.f(1, 2)\n",
        })
        result = self.diff(second)
        self.assertEqual(result["against"], first)
        diff = result["diff"]
        self.assertTrue(diff["same_algorithm"])
        self.assertEqual(diff["modules"]["added"], ["b"])
        self.assertEqual({c["id"]: c["what"] for c in diff["symbols"]["changed"]},
                         {"a.f": "signature", "a.g": "body"})
        self.assertEqual(diff["call_edges"]["added"], ["b -> a.f"])
        self.assertEqual(diff["import_edges"]["added"], ["b -> a"])
        self.assertEqual(diff["findings"]["unused_import"]["new"], ["a: import os"])

    def test_other_algorithm_only_compares_symbols(self):
        old = self.scan({"a.py": "def f():\n    return 1\n"}, algorithm="basic_algo_1")
        new = self.scan({"a.py": "import os\n\ndef f():\n    return 1\n\ndef g():\n    f()\n"})
        diff = self.diff(new, against=old)["diff"]
        self.assertFalse(diff["same_algorithm"])
        self.assertEqual(diff["symbols"]["added"], ["a.g"])
        self.assertEqual((diff["symbols"]["changed"], diff["findings"]), ([], {}))

    def test_runs_of_another_project_are_rejected(self):
        run = self.scan({"a.py": "x = 1\n"})
        other = self.scan({"a.py": "x = 1\n"}, project=db.create_project("other", None, None))
        response = self.client.get(f"/api/runs/{run}/diff", params={"against": other})
        self.assertEqual(response.status_code, 404)


if __name__ == "__main__":
    unittest.main()
