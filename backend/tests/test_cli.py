"""CLI tests. Run from the repo root:  python -m unittest backend.tests.test_cli"""

import contextlib
import hashlib
import io
import json
import os
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

from backend.cli import update
from backend.cli.main import main

SAMPLES = Path(__file__).resolve().parents[2] / "samples"


def run(*args: str) -> tuple[int, str, str]:
    """(exit code, stdout, stderr) of one CLI call."""
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err), mock.patch.dict(os.environ):
        try:
            code = main(list(args))
        except SystemExit as exc:  # argparse exits on --version and bad arguments
            code = exc.code
    return code, out.getvalue(), err.getvalue()


class CliTests(unittest.TestCase):
    def test_json_is_the_engine_output(self):
        code, out, _ = run("analyze", str(SAMPLES / "blog_cycles"), "--format", "json")
        self.assertEqual(code, 0)
        data = json.loads(out)
        self.assertEqual(data["algorithm"], "basic_algo_3")
        self.assertIn("import_cycle", {f["type"] for f in data["findings"]})

    def test_text_summary(self):
        code, out, _ = run("analyze", str(SAMPLES / "blog_cycles"))
        self.assertEqual(code, 0)
        self.assertIn("CodeMap: blog_cycles", out)
        self.assertIn("blog.comments -> blog.posts -> blog.comments", out)
        self.assertIn("blog.legacy.old_rss_feed", out)

    def test_markdown_report_is_saved(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / "report.md"
            code, out, err = run("analyze", str(SAMPLES / "blog_cycles"), "-f", "md", "-o", str(target))
            self.assertEqual((code, out), (0, ""))
            self.assertIn("Saved", err)
            text = target.read_text(encoding="utf-8")
        for heading in ("Entry points", "Riskiest to change", "Dead code", "Code docs"):
            self.assertIn(f"## {heading}", text)
        self.assertIn("### `blog/posts.py`", text)

    def test_every_sample_renders(self):
        for sample in (p for p in SAMPLES.iterdir() if p.is_dir()):
            for style in ("text", "md"):
                with self.subTest(sample=sample.name, style=style):
                    self.assertEqual(run("analyze", str(sample), "-f", style)[0], 0)

    def test_unreadable_file_is_reported(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, "ok.py").write_text("x = 1\n", encoding="utf-8")
            Path(folder, "broken.py").write_text("def (:\n", encoding="utf-8")
            code, out, _ = run("analyze", folder, "-f", "md")
        self.assertEqual(code, 0)
        self.assertIn("Could not be read", out)

    def test_bad_input(self):
        with tempfile.TemporaryDirectory() as empty:
            for path in (empty, os.path.join(empty, "missing")):
                code, out, err = run("analyze", path)
                self.assertEqual((code, out), (2, ""))
                self.assertIn("codemap-cli: ", err)

    def test_analyze_works_offline(self):
        with mock.patch("socket.socket", side_effect=AssertionError("used the network")):
            for style in ("text", "md", "json"):
                self.assertEqual(run("analyze", str(SAMPLES / "mini_shop"), "-f", style)[0], 0)

    def test_help_explains_use_install_and_update(self):
        code, out, _ = run("--help")
        self.assertEqual(code, 0)
        for text in ("codemap-cli analyze .", "environment variables", "codemap-cli update", "offline"):
            self.assertIn(text, out)
        self.assertEqual(run(), (0, out, ""))  # no arguments shows the same help

    def test_version(self):
        with mock.patch.dict(os.environ, {"APP_VERSION": "v9.9"}):
            code, out, _ = run("--version")
        self.assertEqual((code, out.strip()), (0, "codemap-cli v9.9"))


class UpdateTests(unittest.TestCase):
    """`update` against a fake GitHub, on a stand-in for the installed exe."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.exe = Path(folder.name) / update.EXE_NAME
        self.exe.write_bytes(b"old")
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as zf:
            zf.writestr(update.EXE_NAME, b"new")
        self.archive = buffer.getvalue()
        self.digest = hashlib.sha256(self.archive).hexdigest()
        self.url = update.DOWNLOAD_PREFIX + "v2/" + update.ASSET_NAME

    def update(self, current: str = "v1", assets: bool = True) -> tuple[int, str, str]:
        asset = {"name": update.ASSET_NAME, "browser_download_url": self.url, "digest": f"sha256:{self.digest}"}
        app = {"name": "CodeMap.exe", "browser_download_url": "unused"}
        release = {"draft": False, "prerelease": False, "tag_name": "v2", "assets": [app, asset] if assets else [app]}
        replies = {update.RELEASES_API: json.dumps([release]).encode(), self.url: self.archive}
        with (
            mock.patch.object(update, "_download", side_effect=replies.__getitem__),
            mock.patch.object(update.sys, "frozen", True, create=True),
            mock.patch.object(update.sys, "executable", str(self.exe)),
            mock.patch("backend.cli.main.cli_version", return_value=current),
        ):
            return run("update")

    def test_installs_the_new_version(self):
        code, out, _ = self.update()
        self.assertEqual((code, out.strip()), (0, "Updated codemap-cli v1 -> v2."))
        self.assertEqual(self.exe.read_bytes(), b"new")
        self.assertEqual(self.update(current="v2")[1].strip(), "codemap-cli v2 is up to date.")
        self.assertEqual([p.name for p in self.exe.parent.iterdir()], [update.EXE_NAME])  # old copy removed

    def test_failures_keep_the_installed_version(self):
        good_url, good_digest = self.url, self.digest
        for name, url, digest, assets in (
            ("checksum", good_url, "0" * 64, True),
            ("address", "https://example.com/x.zip", good_digest, True),
            ("no cli in release", good_url, good_digest, False),
        ):
            with self.subTest(name):
                self.url, self.digest = url, digest
                self.assertEqual(self.update(assets=assets)[0], 2)
                self.assertEqual(self.exe.read_bytes(), b"old")

    def test_offline_and_source_runs_fail_clearly(self):
        with (
            mock.patch.object(update, "_download", side_effect=OSError("no internet")),
            mock.patch.object(update.sys, "frozen", True, create=True),
            mock.patch.object(update.sys, "executable", str(self.exe)),
        ):
            code, _, err = run("update")
        self.assertEqual(code, 2)
        self.assertIn("no internet", err)
        self.assertIn("git pull", run("update")[2])


if __name__ == "__main__":
    unittest.main()
