"""Exercise cloud ownership without contacting Supabase or using real accounts."""

import io
import tempfile
import unittest
import zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from fastapi import HTTPException
from fastapi.testclient import TestClient

from backend.app import analysis
from backend.app.main import app
from backend.core import engine
from backend.core.engine import db, supabase_db


class MemoryQuery:
    """Small PostgREST test double; real storage code still builds every query."""

    def __init__(self, tables, table):
        self.tables, self.table = tables, table
        self.filters = []
        self.operation = "select"
        self.payload = None
        self.ordering = None
        self.maximum = None
        self.window = None

    def select(self, *args, **kwargs):
        return self

    def eq(self, key, value):
        self.filters.append(lambda row: row.get(key) == value)
        return self

    def in_(self, key, values):
        self.filters.append(lambda row: row.get(key) in values)
        return self

    def order(self, key, desc=False):
        self.ordering = (key, desc)
        return self

    def range(self, start, end):
        self.window = (start, end + 1)
        return self

    def limit(self, maximum):
        self.maximum = maximum
        return self

    def insert(self, payload, returning="representation"):
        self.operation, self.payload = "insert", payload
        return self

    def update(self, payload):
        self.operation, self.payload = "update", payload
        return self

    def delete(self):
        self.operation = "delete"
        return self

    def execute(self):
        rows = self.tables.setdefault(self.table, [])
        if self.operation == "insert":
            payload = self.payload if isinstance(self.payload, list) else [self.payload]
            key = {"analysis_run": "run_id", "signature_item": "item_id"}.get(
                self.table, f"{self.table}_id"
            )
            result = []
            for values in payload:
                row = {key: max((r[key] for r in rows), default=0) + 1, **values}
                rows.append(row)
                result.append(dict(row))
        else:
            result = [r for r in rows if all(f(r) for f in self.filters)]
            if self.operation == "delete":
                self.tables[self.table] = [r for r in rows if r not in result]
            elif self.operation == "update":
                for row in result:
                    row.update(self.payload)
            if self.ordering:
                key, desc = self.ordering
                result.sort(key=lambda row: row[key], reverse=desc)
            if self.window is not None:
                result = result[slice(*self.window)]
            if self.maximum is not None:
                result = result[:self.maximum]
        return SimpleNamespace(data=[dict(r) for r in result], count=len(result))


class CloudProjectHistory(unittest.TestCase):
    USERS = {
        "account-a": "11111111-1111-4111-8111-111111111111",
        "account-b": "22222222-2222-4222-8222-222222222222",
    }

    def setUp(self):
        self.tables = {}
        client = SimpleNamespace(table=lambda table: MemoryQuery(self.tables, table))
        self.enterContext(mock.patch.object(supabase_db, "_client", return_value=client))
        self.enterContext(mock.patch.object(db, "_use_supabase", return_value=True))
        self.enterContext(mock.patch.object(analysis, "is_local_mode", return_value=False))
        self.enterContext(mock.patch.object(analysis, "current_user", side_effect=self.user))
        self.client = TestClient(app)

    def user(self, token):
        if token not in self.USERS:
            raise HTTPException(status_code=401, detail="Invalid token")
        return {"id": self.USERS[token]}

    def headers(self, account):
        return {"Authorization": f"Bearer {account}"}

    def upload(self, account):
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, "w") as zf:
            zf.writestr("app.py", "print('hello')\n")
        response = self.client.post(
            "/api/projects/upload",
            headers=self.headers(account),
            files={"file": ("project.zip", archive.getvalue(), "application/zip")},
            data={"algorithm": "file_stats"},
        )
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def test_two_accounts_upload_reload_and_return_to_their_own_history(self):
        projects = {account: self.upload(account) for account in self.USERS}
        for account in ("account-b", "account-a", "account-b"):
            headers = self.headers(account)
            # A fresh client represents returning after login/reload.
            response = TestClient(app).get("/api/projects", headers=headers)
            self.assertEqual(response.status_code, 200)
            rows = response.json()["projects"]
            self.assertEqual([r["project_id"] for r in rows], [projects[account]["project_id"]])
            self.assertEqual(rows[0]["user_id"], self.USERS[account])
            self.assertEqual(rows[0]["latest_run"]["status"], "done")
            run = self.client.get(
                f"/api/runs/{rows[0]['latest_run']['run_id']}", headers=headers
            )
            self.assertEqual(run.status_code, 200)
            self.assertEqual(run.json()["user_id"], self.USERS[account])

    def test_other_account_cannot_read_delete_or_analyze_a_project(self):
        project = self.upload("account-a")
        headers = self.headers("account-b")
        path = f"/api/projects/{project['project_id']}"
        self.assertEqual(self.client.get(path, headers=headers).status_code, 404)
        self.assertEqual(self.client.delete(path, headers=headers).status_code, 404)
        run_path = f"/api/runs/{project['latest_run']['run_id']}"
        self.assertEqual(self.client.get(run_path, headers=headers).status_code, 404)
        with tempfile.TemporaryDirectory() as folder:
            response = self.client.post("/api/analyze", headers=headers, json={
                "algorithm": "file_stats", "project_id": project["project_id"],
                "project_path": folder,
            })
        self.assertEqual(response.status_code, 403)
        self.assertEqual(len(self.tables["analysis_run"]), 1)

    def test_background_analysis_inherits_request_owner(self):
        headers = self.headers("account-b")
        project = self.client.post("/api/projects", headers=headers, json={"name": "background"}).json()
        owners = []
        with (
            tempfile.TemporaryDirectory() as folder,
            mock.patch.object(analysis, "_require_local_mode", return_value=None),
            mock.patch.object(
                engine.engine, "AFTER_RUN_HOOKS", [lambda run_id: owners.append(db.get_user_id())]
            ),
        ):
            Path(folder, "app.py").write_text("print('hello')\n")
            response = self.client.post("/api/analyze", headers=headers, json={
                "algorithm": "file_stats", "project_id": project["project_id"],
                "project_path": folder,
            })
        self.assertEqual(response.status_code, 202, response.text)
        self.assertEqual(owners, [self.USERS["account-b"]])
        run = self.client.get(f"/api/runs/{response.json()['run_id']}", headers=headers)
        self.assertEqual(run.json()["status"], "done")

    def test_cloud_rejects_local_placeholder_and_missing_tokens(self):
        for headers in ({}, self.headers("local-token")):
            response = self.client.post("/api/projects", headers=headers, json={"name": "orphan"})
            self.assertEqual(response.status_code, 401)
        self.assertEqual(self.tables, {})

    def test_cloud_rejects_authenticated_response_without_a_real_user_id(self):
        with mock.patch.object(analysis, "current_user", return_value={"id": "local-user"}):
            response = self.client.post(
                "/api/projects", headers=self.headers("account-b"), json={"name": "orphan"}
            )
        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.tables, {})

    def test_storage_rejects_missing_owner_instead_of_saving_or_listing_orphans(self):
        for user_id in (None, "local-user"):
            with mock.patch.object(supabase_db, "get_user_id", return_value=user_id):
                with self.assertRaises(ValueError):
                    supabase_db.create_project("orphan", None, None)
                with self.assertRaises(ValueError):
                    supabase_db.list_projects()
        self.assertEqual(self.tables, {})


class StorageConfiguration(unittest.TestCase):
    def test_cloud_requires_shared_storage_and_local_mode_uses_sqlite(self):
        with mock.patch.dict("os.environ", {
            "RUN_LOCAL": "false", "CODEMAP_MODE": "cloud", "SUPABASE_SERVICE_KEY": "",
        }):
            with self.assertRaisesRegex(RuntimeError, "SUPABASE_SERVICE_KEY"):
                db._use_supabase()
            with mock.patch.dict("os.environ", {"RUN_LOCAL": "true"}):
                self.assertFalse(db._use_supabase())
