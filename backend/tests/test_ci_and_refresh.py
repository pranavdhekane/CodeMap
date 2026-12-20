"""Tests for project refresh, multi-branch runs, cloud API keys, and CI analysis."""

import io
import os
import tempfile
import unittest
import zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

_tmp = tempfile.TemporaryDirectory()
os.environ["CODEMAP_DB"] = os.path.join(_tmp.name, "ci_refresh_test.db")

from fastapi import HTTPException  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend.app import analysis  # noqa: E402
from backend.app.main import app  # noqa: E402
from backend.core.engine import db, supabase_db  # noqa: E402
from backend.tests.test_cloud_projects import MemoryQuery  # noqa: E402


def _zip_bytes(entries: dict[str, str], comment: bytes = b"") -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for name, content in entries.items():
            zf.writestr(name, content)
        zf.comment = comment
    return buf.getvalue()


class LocalRefreshAndBranchesTests(unittest.TestCase):
    def setUp(self):
        db.init_db()
        self.client = TestClient(app)
        self.enterContext(mock.patch.object(analysis, "is_local_mode", return_value=True))
        self.enterContext(mock.patch.object(analysis, "ensure_public_host", return_value=None))

    def _fake_download(self, sha: str, files: dict[str, str]):
        def _dl(_source, dest_dir):
            os.makedirs(dest_dir, exist_ok=True)
            for rel, content in files.items():
                Path(dest_dir, rel).write_text(content, encoding="utf-8")
            return sha

        return _dl

    def test_git_import_refresh_multiple_branches_and_failure_preserves_history(self):
        with mock.patch.object(
            analysis,
            "download_public_repo_archive",
            side_effect=self._fake_download("1" * 40, {"app.py": "def v1():\n    return 1\n"}),
        ):
            created = self.client.post(
                "/api/projects/git",
                json={"repo": "https://github.com/acme/demo/tree/main", "algorithm": "file_stats"},
            )
        self.assertEqual(created.status_code, 201, created.text)
        proj = created.json()
        pid = proj["project_id"]
        self.assertEqual(proj["default_branch"], "main")
        self.assertEqual(proj["runs_count"], 1)
        self.assertEqual(proj["latest_run"]["branch"], "main")
        self.assertEqual(proj["latest_run"]["trigger_source"], "manual")

        # Refresh on a second branch without changing default_branch
        with mock.patch.object(
            analysis,
            "download_public_repo_archive",
            side_effect=self._fake_download(
                "2" * 40,
                {"app.py": "def v2():\n    return 2\n", "extra.py": "x = 1\n"},
            ),
        ):
            refreshed = self.client.post(
                f"/api/projects/{pid}/refresh",
                json={"branch": "dev", "algorithm": "file_stats"},
            )
        self.assertEqual(refreshed.status_code, 200, refreshed.text)
        data = refreshed.json()
        self.assertEqual(data["project_id"], pid)
        self.assertEqual(data["default_branch"], "main")
        self.assertEqual(data["runs_count"], 2)
        self.assertEqual(data["branches"], ["main", "dev"])
        self.assertEqual(data["latest_run"]["branch"], "dev")
        self.assertEqual(data["latest_run"]["trigger_source"], "refresh")
        self.assertEqual(data["latest_run"]["commit_hash"], "2" * 40)
        self.assertEqual(data["latest_run"]["files_count"], 2)

        # Simulate a failing refresh run — must keep project & latest done run intact
        with (
            mock.patch.object(
                analysis,
                "download_public_repo_archive",
                side_effect=self._fake_download("3" * 40, {"app.py": "x = 1\n"}),
            ),
            mock.patch.object(analysis.engine, "run_now", side_effect=RuntimeError("boom")),
        ):
            failed = self.client.post(
                f"/api/projects/{pid}/refresh",
                json={"branch": "broken", "algorithm": "file_stats"},
            )
        self.assertEqual(failed.status_code, 422)

        after = self.client.get(f"/api/projects/{pid}").json()
        self.assertEqual(after["latest_run"]["commit_hash"], "2" * 40)
        self.assertEqual(after["latest_run"]["status"], "done")

        runs = self.client.get(f"/api/projects/{pid}/runs").json()["runs"]
        self.assertEqual(len(runs), 2)
        self.assertEqual([r["branch"] for r in runs], ["dev", "main"])

    def test_refresh_rejects_non_git_project(self):
        proj = self.client.post("/api/projects", json={"name": "zip-only"}).json()
        resp = self.client.post(f"/api/projects/{proj['project_id']}/refresh")
        self.assertEqual(resp.status_code, 400)

    def test_ci_and_key_endpoints_forbidden_in_local_mode(self):
        self.assertEqual(self.client.get("/api/keys").status_code, 403)
        self.assertEqual(
            self.client.post("/api/keys", json={"name": "local"}).status_code, 403
        )
        self.assertEqual(self.client.delete("/api/keys/1").status_code, 403)
        self.assertEqual(
            self.client.post("/api/ci/analyze", data={"repo": "acme/demo"}).status_code,
            403,
        )


class CloudApiKeysAndCiTests(unittest.TestCase):
    USERS = {
        "user-a": "11111111-1111-4111-8111-111111111111",
        "user-b": "22222222-2222-4222-8222-222222222222",
    }

    def setUp(self):
        self.tables = {}
        client = SimpleNamespace(table=lambda table: MemoryQuery(self.tables, table))
        self.enterContext(mock.patch.object(supabase_db, "_client", return_value=client))
        self.enterContext(mock.patch.object(db, "_use_supabase", return_value=True))
        self.enterContext(mock.patch.object(analysis, "is_local_mode", return_value=False))
        self.enterContext(mock.patch.object(analysis, "ensure_public_host", return_value=None))
        self.enterContext(mock.patch.object(analysis, "current_user", side_effect=self._user))
        self.client = TestClient(app)

    def _user(self, token: str):
        if token not in self.USERS:
            raise HTTPException(status_code=401, detail="Invalid token")
        return {"id": self.USERS[token]}

    def _auth(self, token: str):
        return {"Authorization": f"Bearer {token}"}

    def test_api_key_lifecycle_and_ci_zip_groups_runs_on_same_project(self):
        # Create account-wide API key for user-a
        created = self.client.post(
            "/api/keys",
            headers=self._auth("user-a"),
            json={"name": "GitHub Actions"},
        )
        self.assertEqual(created.status_code, 201, created.text)
        key_body = created.json()
        raw_key = key_body["api_key"]
        self.assertTrue(raw_key.startswith("cm_"))
        self.assertNotIn("key_hash", key_body)

        # Listing never exposes key_hash or raw key
        listed = self.client.get("/api/keys", headers=self._auth("user-a")).json()["keys"]
        self.assertEqual(len(listed), 1)
        self.assertNotIn("key_hash", listed[0])
        self.assertNotIn("api_key", listed[0])

        # user-b cannot see or revoke user-a's key
        self.assertEqual(
            self.client.get("/api/keys", headers=self._auth("user-b")).json()["keys"], []
        )
        self.assertEqual(
            self.client.delete(
                f"/api/keys/{key_body['api_key_id']}", headers=self._auth("user-b")
            ).status_code,
            404,
        )

        # First CI run auto-attaches project
        z1 = _zip_bytes({"app.py": "def run():\n    return 1\n"})
        run1 = self.client.post(
            "/api/ci/analyze",
            headers=self._auth(raw_key),
            data={
                "repo": "acme/cloud-app",
                "branch": "main",
                "commit_hash": "a" * 40,
                "git_ref": "refs/heads/main",
                "event_name": "push",
                "algorithm": "file_stats",
            },
            files={"file": ("src.zip", z1, "application/zip")},
        )
        self.assertEqual(run1.status_code, 201, run1.text)
        pid = run1.json()["project_id"]

        # Second CI run (release tag) appends to SAME project
        z2 = _zip_bytes({"app.py": "def run():\n    return 2\n", "mod.py": "y = 1\n"})
        run2 = self.client.post(
            "/api/ci/analyze",
            headers=self._auth(raw_key),
            data={
                "repo": "https://github.com/acme/cloud-app.git",
                "git_ref": "refs/tags/v1.0.0",
                "commit_hash": "b" * 40,
                "event_name": "release",
                "algorithm": "file_stats",
            },
            files={"file": ("src.zip", z2, "application/zip")},
        )
        self.assertEqual(run2.status_code, 201, run2.text)
        self.assertEqual(run2.json()["project_id"], pid)
        self.assertEqual(run2.json()["project"]["runs_count"], 2)
        self.assertEqual(run2.json()["project"]["branches"], ["main", "v1.0.0"])

        runs = self.client.get(
            f"/api/projects/{pid}/runs", headers=self._auth("user-a")
        ).json()["runs"]
        self.assertEqual(len(runs), 2)
        self.assertEqual(runs[0]["trigger_source"], "github_actions")
        self.assertEqual(runs[0]["event_name"], "release")
        self.assertEqual(runs[0]["branch"], "v1.0.0")
        self.assertEqual(runs[1]["event_name"], "push")

        # user-b cannot read user-a's runs
        self.assertEqual(
            self.client.get(
                f"/api/projects/{pid}/runs", headers=self._auth("user-b")
            ).status_code,
            404,
        )

        # Revoked key is rejected
        rev = self.client.delete(
            f"/api/keys/{key_body['api_key_id']}", headers=self._auth("user-a")
        )
        self.assertEqual(rev.status_code, 204)
        denied = self.client.post(
            "/api/ci/analyze",
            headers=self._auth(raw_key),
            data={"repo": "acme/cloud-app", "algorithm": "file_stats"},
            files={"file": ("src.zip", z2, "application/zip")},
        )
        self.assertEqual(denied.status_code, 401)

    def test_scoped_api_key_rejects_other_project_or_repo(self):
        p1 = self.client.post(
            "/api/projects",
            headers=self._auth("user-a"),
            json={"name": "one", "repo_url": "https://github.com/acme/one"},
        ).json()
        p2 = self.client.post(
            "/api/projects",
            headers=self._auth("user-a"),
            json={"name": "two", "repo_url": "https://github.com/acme/two"},
        ).json()

        scoped_key = self.client.post(
            "/api/keys",
            headers=self._auth("user-a"),
            json={"name": "one-only", "project_id": p1["project_id"]},
        ).json()["api_key"]

        z = _zip_bytes({"app.py": "x = 1\n"})
        wrong_id = self.client.post(
            "/api/ci/analyze",
            headers=self._auth(scoped_key),
            data={"project_id": str(p2["project_id"]), "algorithm": "file_stats"},
            files={"file": ("src.zip", z, "application/zip")},
        )
        self.assertEqual(wrong_id.status_code, 403)

        wrong_repo = self.client.post(
            "/api/ci/analyze",
            headers=self._auth(scoped_key),
            data={"repo": "acme/other", "algorithm": "file_stats"},
            files={"file": ("src.zip", z, "application/zip")},
        )
        self.assertEqual(wrong_repo.status_code, 403)

        right_id_wrong_repo = self.client.post(
            "/api/ci/analyze",
            headers=self._auth(scoped_key),
            data={
                "project_id": str(p1["project_id"]),
                "repo": "acme/other",
                "algorithm": "file_stats",
            },
            files={"file": ("src.zip", z, "application/zip")},
        )
        self.assertEqual(right_id_wrong_repo.status_code, 403)

        unscoped_key = self.client.post(
            "/api/keys",
            headers=self._auth("user-a"),
            json={"name": "account-wide"},
        ).json()["api_key"]
        unscoped_mismatch = self.client.post(
            "/api/ci/analyze",
            headers=self._auth(unscoped_key),
            data={
                "project_id": str(p1["project_id"]),
                "repo": "acme/two",
                "algorithm": "file_stats",
            },
            files={"file": ("src.zip", z, "application/zip")},
        )
        self.assertEqual(unscoped_mismatch.status_code, 409)

        right_id_git_suffix = self.client.post(
            "/api/ci/analyze",
            headers=self._auth(unscoped_key),
            data={
                "project_id": str(p1["project_id"]),
                "repo": "https://github.com/acme/one.git",
                "branch": "main",
                "algorithm": "file_stats",
            },
            files={"file": ("src.zip", z, "application/zip")},
        )
        self.assertEqual(right_id_git_suffix.status_code, 201, right_id_git_suffix.text)
        self.assertEqual(right_id_git_suffix.json()["project_id"], p1["project_id"])

        right_proj = self.client.post(
            "/api/ci/analyze",
            headers=self._auth(scoped_key),
            data={"repo": "acme/one", "branch": "main", "algorithm": "file_stats"},
            files={"file": ("src.zip", z, "application/zip")},
        )
        self.assertEqual(right_proj.status_code, 201, right_proj.text)
        self.assertEqual(right_proj.json()["project_id"], p1["project_id"])

    def test_ci_pull_mode_downloads_public_repo_without_file(self):
        raw_key = self.client.post(
            "/api/keys",
            headers=self._auth("user-a"),
            json={"name": "pull-key"},
        ).json()["api_key"]

        def fake_dl(_source, dest_dir):
            os.makedirs(dest_dir, exist_ok=True)
            Path(dest_dir, "main.py").write_text("print('ok')\n", encoding="utf-8")
            return "c" * 40

        with mock.patch.object(analysis, "download_public_repo_archive", side_effect=fake_dl):
            resp = self.client.post(
                "/api/ci/analyze",
                headers=self._auth(raw_key),
                data={"repo": "acme/pub", "branch": "main", "algorithm": "file_stats"},
            )
        self.assertEqual(resp.status_code, 201, resp.text)
        self.assertEqual(resp.json()["project"]["latest_run"]["commit_hash"], "c" * 40)


if __name__ == "__main__":
    unittest.main()
