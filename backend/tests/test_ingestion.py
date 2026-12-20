"""Tests for public git repository and local folder ingestion endpoints."""

import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

_tmp = tempfile.TemporaryDirectory()
os.environ["CODEMAP_DB"] = os.path.join(_tmp.name, "ingestion_test.db")

from fastapi.testclient import TestClient  # noqa: E402

from backend.app import analysis, ingestion  # noqa: E402
from backend.app.main import app  # noqa: E402
from backend.core.engine import db  # noqa: E402


class GitSourceParsingTests(unittest.TestCase):
    def test_github_shorthand(self):
        parsed = ingestion.parse_git_source("pallets/flask")
        self.assertEqual(parsed.clone_url, "https://github.com/pallets/flask.git")
        self.assertEqual(parsed.repo_url, "https://github.com/pallets/flask")
        self.assertEqual(parsed.hostname, "github.com")
        self.assertEqual(parsed.default_name, "flask")
        self.assertIsNone(parsed.branch)

    def test_https_urls_and_subgroups(self):
        gh = ingestion.parse_git_source("https://github.com/psf/requests.git/")
        self.assertEqual(gh.clone_url, "https://github.com/psf/requests.git")
        self.assertEqual(gh.repo_url, "https://github.com/psf/requests")
        self.assertEqual(gh.default_name, "requests")

        gl = ingestion.parse_git_source("https://gitlab.com/group/sub/my-proj")
        self.assertEqual(gl.clone_url, "https://gitlab.com/group/sub/my-proj")
        self.assertEqual(gl.repo_url, "https://gitlab.com/group/sub/my-proj")
        self.assertEqual(gl.default_name, "my-proj")

        no_scheme = ingestion.parse_git_source("github.com/encode/httpx")
        self.assertEqual(no_scheme.clone_url, "https://github.com/encode/httpx")
        self.assertEqual(no_scheme.default_name, "httpx")

    def test_github_tree_branch_url(self):
        parsed = ingestion.parse_git_source("https://github.com/pallets/flask/tree/main")
        self.assertEqual(parsed.clone_url, "https://github.com/pallets/flask.git")
        self.assertEqual(parsed.branch, "main")
        self.assertEqual(parsed.default_name, "flask")

        nested = ingestion.parse_git_source("https://github.com/org/repo/tree/release/v2")
        self.assertEqual(nested.branch, "release/v2")

    def test_rejects_unsafe_or_invalid_inputs(self):
        bad_inputs = [
            "",
            "   ",
            "-oProxyCommand=evil",
            "file:///etc/passwd",
            "http://github.com/user/repo",
            "ssh://git@github.com/user/repo.git",
            "git://github.com/user/repo.git",
            "https://user:pass@github.com/user/repo",
            "https://github.com/user/repo?token=secret",
            "https://github.com/only-owner",
            "https://github.com/a/../b",
            "just-one-word",
            "a/b/c",
            "https://github.com/user/repo/tree/-bad",
            "https://github.com/user/repo/tree/a..b",
        ]
        for raw in bad_inputs:
            with self.subTest(raw=raw):
                with self.assertRaises(ValueError):
                    ingestion.parse_git_source(raw)

    def test_ensure_public_host_blocks_private_and_loopback(self):
        for host in ("localhost", "127.0.0.1", "::1", "10.0.0.5", "169.254.169.254", "192.168.1.1"):
            with self.subTest(host=host):
                with self.assertRaises(ValueError):
                    ingestion.ensure_public_host(host)

        with mock.patch.object(
            ingestion.socket,
            "getaddrinfo",
            return_value=[(None, None, None, None, ("140.82.114.4", 443))],
        ):
            ingestion.ensure_public_host("github.com")

        with mock.patch.object(
            ingestion.socket,
            "getaddrinfo",
            return_value=[(None, None, None, None, ("127.0.0.1", 443))],
        ):
            with self.assertRaises(ValueError):
                ingestion.ensure_public_host("rebind.example.com")


class IngestionApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sample_dir = tempfile.TemporaryDirectory()
        Path(cls.sample_dir.name, "main.py").write_text(
            "from helper import run\n\nrun()\n", encoding="utf-8"
        )
        Path(cls.sample_dir.name, "helper.py").write_text(
            "def run():\n    return 'ok'\n", encoding="utf-8"
        )
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls):
        cls.sample_dir.cleanup()

    def setUp(self):
        db.init_db()

    def test_local_folder_ingestion_in_local_mode(self):
        with mock.patch.object(analysis, "is_local_mode", return_value=True):
            # Include surrounding quotes like Windows "Copy as path"
            quoted = f'"{self.sample_dir.name}"'
            resp = self.client.post(
                "/api/projects/local",
                json={"path": quoted, "name": "local-demo"},
            )
        self.assertEqual(resp.status_code, 201, resp.text)
        data = resp.json()
        self.assertEqual(data["name"], "local-demo")
        self.assertIsNone(data["repo_url"])
        self.assertEqual(data["latest_run"]["status"], "done")
        self.assertEqual(data["latest_run"]["files_count"], 2)

    def test_local_folder_rejected_in_cloud_mode(self):
        with (
            mock.patch.object(analysis, "is_local_mode", return_value=False),
            mock.patch.object(
                analysis,
                "current_user",
                return_value={"id": "11111111-1111-4111-8111-111111111111"},
            ),
        ):
            resp = self.client.post(
                "/api/projects/local",
                headers={"Authorization": "Bearer valid-token"},
                json={"path": self.sample_dir.name},
            )
        self.assertEqual(resp.status_code, 403)

    def test_local_folder_validation_errors(self):
        with mock.patch.object(analysis, "is_local_mode", return_value=True):
            missing = self.client.post(
                "/api/projects/local",
                json={"path": os.path.join(self.sample_dir.name, "missing-dir")},
            )
            self.assertEqual(missing.status_code, 422)

            with tempfile.TemporaryDirectory() as empty_dir:
                Path(empty_dir, "README.md").write_text("# no python\n", encoding="utf-8")
                no_py = self.client.post(
                    "/api/projects/local",
                    json={"path": empty_dir},
                )
                self.assertEqual(no_py.status_code, 422)

    def test_git_ingestion_clones_and_cleans_up_temp_dir(self):
        created_dirs: list[str] = []

        def fake_clone(source, dest_dir):
            created_dirs.append(dest_dir)
            os.makedirs(dest_dir, exist_ok=True)
            Path(dest_dir, "app.py").write_text("def greet():\n    return 1\n", encoding="utf-8")
            Path(dest_dir, "util.py").write_text("def helper():\n    return 2\n", encoding="utf-8")
            return "abc123def456"

        with (
            mock.patch.object(analysis, "is_local_mode", return_value=True),
            mock.patch.object(analysis, "ensure_public_host", return_value=None),
            mock.patch.object(analysis, "clone_public_repo", side_effect=fake_clone),
        ):
            resp = self.client.post(
                "/api/projects/git",
                json={"repo": "acme/sample-py"},
            )

        self.assertEqual(resp.status_code, 201, resp.text)
        data = resp.json()
        self.assertEqual(data["name"], "sample-py")
        self.assertEqual(data["repo_url"], "https://github.com/acme/sample-py")
        self.assertEqual(data["latest_run"]["status"], "done")
        self.assertEqual(data["latest_run"]["commit_hash"], "abc123def456")
        self.assertEqual(data["latest_run"]["files_count"], 2)
        self.assertEqual(len(created_dirs), 1)
        self.assertFalse(os.path.exists(created_dirs[0]))

    def test_git_ingestion_rejects_bad_url_and_private_host(self):
        with mock.patch.object(analysis, "is_local_mode", return_value=True):
            bad_url = self.client.post(
                "/api/projects/git",
                json={"repo": "file:///etc/passwd"},
            )
            self.assertEqual(bad_url.status_code, 400)

            private_host = self.client.post(
                "/api/projects/git",
                json={"repo": "https://127.0.0.1/user/repo"},
            )
            self.assertEqual(private_host.status_code, 400)

            bad_algo = self.client.post(
                "/api/projects/git",
                json={"repo": "acme/sample-py", "algorithm": "does-not-exist"},
            )
            self.assertEqual(bad_algo.status_code, 404)

    def test_clone_command_works_with_windows_git_devnull(self):
        with tempfile.TemporaryDirectory() as src_dir, tempfile.TemporaryDirectory() as dst_parent:
            Path(src_dir, "hello.py").write_text("x = 1\n", encoding="utf-8")
            subprocess.run(["git", "init", src_dir], check=True, capture_output=True)
            subprocess.run(
                ["git", "-C", src_dir, "config", "user.email", "test@example.com"],
                check=True,
                capture_output=True,
            )
            subprocess.run(
                ["git", "-C", src_dir, "config", "user.name", "Test"],
                check=True,
                capture_output=True,
            )
            subprocess.run(["git", "-C", src_dir, "add", "hello.py"], check=True, capture_output=True)
            subprocess.run(
                ["git", "-C", src_dir, "commit", "-m", "init"],
                check=True,
                capture_output=True,
            )
            sha = ingestion.read_git_commit_hash(src_dir)
            self.assertIsNotNone(sha)
            self.assertEqual(len(sha), 40)

            # Verify remove_tree_force cleanly deletes read-only .git objects
            copy_dir = os.path.join(dst_parent, "ro_tree")
            os.makedirs(copy_dir)
            ro_file = os.path.join(copy_dir, "pack.idx")
            Path(ro_file).write_text("data", encoding="utf-8")
            os.chmod(ro_file, 0o444)
            ingestion.remove_tree_force(copy_dir)
            self.assertFalse(os.path.exists(copy_dir))


if __name__ == "__main__":
    unittest.main()
