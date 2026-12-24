"""Tests for public repository archive and local folder ingestion endpoints."""

import io
import os
import stat
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock
from urllib.error import HTTPError, URLError
from urllib.request import Request

_tmp = tempfile.TemporaryDirectory()
os.environ["CODEMAP_DB"] = os.path.join(_tmp.name, "ingestion_test.db")

from fastapi.testclient import TestClient  # noqa: E402

from backend.app import analysis, ingestion  # noqa: E402
from backend.app.main import app  # noqa: E402
from backend.core.engine import db  # noqa: E402
from backend.core.engine.validation import ValidationError  # noqa: E402


def _make_zip_bytes(entries: dict[str, bytes | str], comment: bytes = b"") -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, content in entries.items():
            data = content.encode("utf-8") if isinstance(content, str) else content
            zf.writestr(name, data)
        zf.comment = comment
    return buf.getvalue()


class _FakeResponse:
    def __init__(self, payload: bytes, headers: dict[str, str] | None = None):
        self._buf = io.BytesIO(payload)
        self.headers = headers or {}

    def read(self, size: int = -1) -> bytes:
        return self._buf.read(size)

    def __enter__(self):
        return self

    def __exit__(self, *_exc):
        return False


class _FakeOpener:
    def __init__(self, result):
        self._result = result

    def open(self, _request, timeout=None):
        if isinstance(self._result, Exception):
            raise self._result
        return self._result


class GitSourceParsingTests(unittest.TestCase):
    def test_github_shorthand(self):
        parsed = ingestion.parse_git_source("pallets/flask")
        self.assertEqual(
            parsed.archive_url,
            "https://github.com/pallets/flask/archive/HEAD.zip",
        )
        self.assertEqual(parsed.repo_url, "https://github.com/pallets/flask")
        self.assertEqual(parsed.hostname, "github.com")
        self.assertEqual(parsed.default_name, "flask")
        self.assertIsNone(parsed.branch)

    def test_supported_hosts_and_subgroups(self):
        gh = ingestion.parse_git_source("https://github.com/psf/requests.git/")
        self.assertEqual(
            gh.archive_url,
            "https://github.com/psf/requests/archive/HEAD.zip",
        )
        self.assertEqual(gh.repo_url, "https://github.com/psf/requests")
        self.assertEqual(gh.default_name, "requests")

        gl = ingestion.parse_git_source("https://gitlab.com/group/sub/my-proj")
        self.assertEqual(
            gl.archive_url,
            "https://gitlab.com/group/sub/my-proj/-/archive/HEAD/my-proj-HEAD.zip",
        )
        self.assertEqual(gl.repo_url, "https://gitlab.com/group/sub/my-proj")
        self.assertEqual(gl.default_name, "my-proj")

        gl_branch = ingestion.parse_git_source(
            "https://gitlab.com/group/sub/my-proj/-/tree/release/v2"
        )
        self.assertEqual(
            gl_branch.archive_url,
            "https://gitlab.com/group/sub/my-proj/-/archive/release/v2/my-proj-release-v2.zip",
        )
        self.assertEqual(gl_branch.branch, "release/v2")

        bb = ingestion.parse_git_source("https://bitbucket.org/team/pkg/src/main")
        self.assertEqual(
            bb.archive_url,
            "https://bitbucket.org/team/pkg/get/main.zip",
        )
        self.assertEqual(bb.repo_url, "https://bitbucket.org/team/pkg")
        self.assertEqual(bb.branch, "main")

        cb = ingestion.parse_git_source("https://codeberg.org/forgejo/forgejo")
        self.assertEqual(
            cb.archive_url,
            "https://codeberg.org/forgejo/forgejo/archive/HEAD.zip",
        )
        self.assertEqual(cb.repo_url, "https://codeberg.org/forgejo/forgejo")

        cb_branch = ingestion.parse_git_source(
            "https://codeberg.org/org/repo/src/branch/dev/v1"
        )
        self.assertEqual(
            cb_branch.archive_url,
            "https://codeberg.org/org/repo/archive/dev/v1.zip",
        )
        self.assertEqual(cb_branch.branch, "dev/v1")

        no_scheme = ingestion.parse_git_source("github.com/encode/httpx")
        self.assertEqual(
            no_scheme.archive_url,
            "https://github.com/encode/httpx/archive/HEAD.zip",
        )
        self.assertEqual(no_scheme.default_name, "httpx")

    def test_github_tree_branch_url(self):
        parsed = ingestion.parse_git_source("https://github.com/pallets/flask/tree/main")
        self.assertEqual(
            parsed.archive_url,
            "https://github.com/pallets/flask/archive/refs/heads/main.zip",
        )
        self.assertEqual(parsed.branch, "main")
        self.assertEqual(parsed.default_name, "flask")

        nested = ingestion.parse_git_source("https://github.com/org/repo/tree/release/v2")
        self.assertEqual(nested.branch, "release/v2")
        self.assertEqual(
            nested.archive_url,
            "https://github.com/org/repo/archive/refs/heads/release/v2.zip",
        )

    def test_rejects_unsafe_or_unsupported_inputs(self):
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
            "https://github.com/owner/repo/issues",
            "https://example.com/user/repo",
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


class ArchiveDownloadAndExtractionTests(unittest.TestCase):
    def test_redirect_handler_blocks_downgrade_private_host_and_excess_hops(self):
        req = Request("https://github.com/pallets/flask/archive/HEAD.zip")
        handler = ingestion._SafeHTTPSRedirectHandler(max_redirects=2)

        with self.assertRaises(ValueError):
            handler.redirect_request(
                req, None, 302, "Found", {}, "http://codeload.github.com/repo.zip"
            )

        with mock.patch.object(
            ingestion, "ensure_public_host", side_effect=ValueError("private host")
        ):
            with self.assertRaises(ValueError):
                handler.redirect_request(
                    req, None, 302, "Found", {}, "https://127.0.0.1/repo.zip"
                )

        # Exhaust remaining redirect budget and confirm exceeding max_redirects fails.
        with mock.patch.object(ingestion, "ensure_public_host", return_value=None):
            with self.assertRaises(ValueError):
                handler.redirect_request(
                    req, None, 302, "Found", {}, "https://codeload.github.com/repo.zip"
                )

    def test_extracts_only_python_files_strips_root_skips_symlinks_and_reads_sha(self):
        sha = "49943b5a94413a530761350f04e896f76e8d620e"
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as zf:
            zf.writestr("venv/app.py", "def main():\n    return 1\n")
            zf.writestr("venv/types.pyi", "def main() -> int: ...\n")
            zf.writestr("venv/README.md", "# ignore me\n")
            zf.writestr("venv/.venv/ignored.py", "x = 1\n")
            zf.writestr("venv/__pycache__/ignored.py", "x = 2\n")
            zf.writestr("venv/node_modules/ignored.py", "x = 3\n")
            symlink = zipfile.ZipInfo("venv/link.py")
            symlink.external_attr = (stat.S_IFLNK | 0o777) << 16
            zf.writestr(symlink, "../outside.py")
            zf.comment = sha.encode("ascii")

        with tempfile.TemporaryDirectory() as tmp_dir:
            zip_path = os.path.join(tmp_dir, "repo.zip")
            extract_dir = os.path.join(tmp_dir, "out")
            Path(zip_path).write_bytes(buf.getvalue())

            got_sha = ingestion._extract_python_archive(zip_path, extract_dir)
            self.assertEqual(got_sha, sha)
            extracted = sorted(
                str(p.relative_to(extract_dir)).replace("\\", "/")
                for p in Path(extract_dir).rglob("*")
                if p.is_file()
            )
            self.assertEqual(extracted, ["app.py", "types.pyi"])

    def test_rejects_unsafe_zip_paths(self):
        # Backslash entries are normalized by Python's ZipFile reader on Windows,
        # so verify _safe_zip_parts directly for cross-platform safety as well.
        with self.assertRaises(ValueError):
            ingestion._safe_zip_parts("a\\b.py")

        for bad_name in ("../evil.py", "/etc/evil.py", "C:evil.py", "a/../../b.py", "a\\..\\b.py"):
            with self.subTest(bad_name=bad_name):
                buf = io.BytesIO()
                with zipfile.ZipFile(buf, "w") as zf:
                    info = zipfile.ZipInfo("placeholder.py")
                    info.filename = bad_name
                    zf.writestr(info, b"x = 1\n")
                with tempfile.TemporaryDirectory() as tmp_dir:
                    zip_path = os.path.join(tmp_dir, "bad.zip")
                    Path(zip_path).write_bytes(buf.getvalue())
                    with self.assertRaises(ValueError):
                        ingestion._extract_python_archive(zip_path, os.path.join(tmp_dir, "out"))

    def test_enforces_download_and_extracted_size_limits(self):
        source = ingestion.parse_git_source("acme/sample-py")
        payload = _make_zip_bytes({"repo-main/app.py": "x = 1\n"})

        with (
            mock.patch.object(ingestion, "ensure_public_host", return_value=None),
            mock.patch.object(ingestion, "MAX_ARCHIVE_BYTES", len(payload) - 1),
            mock.patch.object(
                ingestion,
                "build_opener",
                return_value=_FakeOpener(_FakeResponse(payload)),
            ),
            tempfile.TemporaryDirectory() as tmp_dir,
        ):
            with self.assertRaises(ValidationError):
                ingestion.download_public_repo_archive(source, os.path.join(tmp_dir, "out"))

        with (
            mock.patch.object(ingestion, "ensure_public_host", return_value=None),
            mock.patch.object(ingestion, "MAX_ARCHIVE_BYTES", 1024),
            mock.patch.object(
                ingestion,
                "build_opener",
                return_value=_FakeOpener(
                    _FakeResponse(b"", headers={"Content-Length": "999999"})
                ),
            ),
            tempfile.TemporaryDirectory() as tmp_dir,
        ):
            with self.assertRaises(ValidationError):
                ingestion.download_public_repo_archive(source, os.path.join(tmp_dir, "out"))

        with (
            mock.patch.object(ingestion, "MAX_REPO_BYTES", 5),
            tempfile.TemporaryDirectory() as tmp_dir,
        ):
            zip_path = os.path.join(tmp_dir, "big.zip")
            Path(zip_path).write_bytes(_make_zip_bytes({"repo/app.py": "x = 1234567890\n"}))
            with self.assertRaises(ValidationError):
                ingestion._extract_python_archive(zip_path, os.path.join(tmp_dir, "out"))

    def test_download_maps_http_and_timeout_errors(self):
        source = ingestion.parse_git_source("https://github.com/acme/missing/tree/nope")
        not_found = HTTPError(source.archive_url, 404, "Not Found", {}, io.BytesIO(b""))
        rate_limited = HTTPError(source.archive_url, 429, "Too Many Requests", {}, io.BytesIO(b""))
        timed_out = URLError(TimeoutError("timed out"))

        with (
            mock.patch.object(ingestion, "ensure_public_host", return_value=None),
            tempfile.TemporaryDirectory() as tmp_dir,
        ):
            with mock.patch.object(
                ingestion, "build_opener", return_value=_FakeOpener(not_found)
            ):
                with self.assertRaisesRegex(ValueError, "Branch 'nope'"):
                    ingestion.download_public_repo_archive(source, os.path.join(tmp_dir, "out"))

            with mock.patch.object(
                ingestion, "build_opener", return_value=_FakeOpener(rate_limited)
            ):
                with self.assertRaisesRegex(ValueError, "rate limit"):
                    ingestion.download_public_repo_archive(source, os.path.join(tmp_dir, "out"))

            with mock.patch.object(
                ingestion, "build_opener", return_value=_FakeOpener(timed_out)
            ):
                with self.assertRaises(TimeoutError):
                    ingestion.download_public_repo_archive(source, os.path.join(tmp_dir, "out"))

    def test_download_and_extract_end_to_end_without_git(self):
        sha = "a" * 40
        source = ingestion.parse_git_source("acme/sample-py")
        payload = _make_zip_bytes(
            {"sample-py-main/app.py": "def run():\n    return 1\n"},
            comment=sha.encode("ascii"),
        )
        with (
            mock.patch.object(ingestion, "ensure_public_host", return_value=None),
            mock.patch.object(
                ingestion,
                "build_opener",
                return_value=_FakeOpener(_FakeResponse(payload)),
            ),
            tempfile.TemporaryDirectory() as tmp_dir,
        ):
            extract_dir = os.path.join(tmp_dir, "repo")
            got_sha = ingestion.download_public_repo_archive(source, extract_dir)
            self.assertEqual(got_sha, sha)
            self.assertTrue(Path(extract_dir, "app.py").is_file())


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
        self.assertIsNone(data["latest_run"]["commit_hash"])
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

    def test_choose_local_folder(self):
        def choose(**behaviour):
            with (
                mock.patch.object(analysis, "is_local_mode", return_value=True),
                mock.patch.object(analysis, "choose_folder", **behaviour),
            ):
                return self.client.post("/api/local/choose-folder")

        chosen = choose(return_value=self.sample_dir.name)
        self.assertEqual(
            chosen.json(), {"path": os.path.normpath(self.sample_dir.name), "python_files": 2}
        )
        self.assertEqual(choose(return_value=None).json(), {"path": None, "python_files": 0})
        self.assertEqual(choose(side_effect=analysis.DialogAlreadyOpen).status_code, 409)
        self.assertEqual(choose(side_effect=analysis.DialogUnavailable).status_code, 501)

    def test_folder_window_never_opens_in_cloud_mode(self):
        user = {"id": "11111111-1111-4111-8111-111111111111"}
        with (
            mock.patch.object(analysis, "is_local_mode", return_value=False),
            mock.patch.object(analysis, "current_user", return_value=user),
            mock.patch.object(analysis, "choose_folder") as choose,
        ):
            resp = self.client.post(
                "/api/local/choose-folder", headers={"Authorization": "Bearer valid-token"}
            )
        self.assertEqual(resp.status_code, 403)
        choose.assert_not_called()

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

    def test_git_ingestion_downloads_archive_and_cleans_up_temp_dir(self):
        created_dirs: list[str] = []

        def fake_download(source, dest_dir):
            created_dirs.append(dest_dir)
            os.makedirs(dest_dir, exist_ok=True)
            Path(dest_dir, "app.py").write_text("def greet():\n    return 1\n", encoding="utf-8")
            Path(dest_dir, "util.py").write_text("def helper():\n    return 2\n", encoding="utf-8")
            return "abc123def456"

        with (
            mock.patch.object(analysis, "is_local_mode", return_value=True),
            mock.patch.object(analysis, "ensure_public_host", return_value=None),
            mock.patch.object(analysis, "download_public_repo_archive", side_effect=fake_download),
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

    def test_git_ingestion_rejects_bad_url_unsupported_host_and_bad_algo(self):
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

            unsupported_host = self.client.post(
                "/api/projects/git",
                json={"repo": "https://example.com/user/repo"},
            )
            self.assertEqual(unsupported_host.status_code, 400)

            bad_algo = self.client.post(
                "/api/projects/git",
                json={"repo": "acme/sample-py", "algorithm": "does-not-exist"},
            )
            self.assertEqual(bad_algo.status_code, 404)


if __name__ == "__main__":
    unittest.main()
