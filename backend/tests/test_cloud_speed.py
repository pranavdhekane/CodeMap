"""Cloud mode must stay cheap in round trips, and share one HTTP client safely."""

import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace
from unittest import mock

from fastapi import HTTPException

from backend.app import auth
from backend.core.engine import _http, supabase_db
from backend.tests.test_cloud_projects import MemoryQuery

USER_ID = "11111111-1111-4111-8111-111111111111"


class RoundTrips(unittest.TestCase):
    def setUp(self):
        self.tables, self.queries = {}, []

        def table(name):
            self.queries.append(name)
            return MemoryQuery(self.tables, name)

        self.enterContext(
            mock.patch.object(supabase_db, "_client", return_value=SimpleNamespace(table=table))
        )
        supabase_db.set_user_context(USER_ID)
        self.addCleanup(supabase_db.set_user_context, None)

    def test_project_list_does_not_query_once_per_project(self):
        counts = {"files_count": 1}
        self.tables["project"] = [
            {"project_id": i, "user_id": USER_ID, "name": f"p{i}"} for i in range(1, 21)
        ]
        self.tables["analysis_run"] = [
            {"run_id": 100 * i + n, "project_id": i, "status": status, "counts": counts}
            for i in range(1, 20) for n, status in enumerate(("done", "done", "failed"))
        ]
        projects = supabase_db.list_projects()
        self.assertEqual(self.queries, ["project", "analysis_run"])
        self.assertEqual([p["project_id"] for p in projects], list(range(20, 0, -1)))
        self.assertIsNone(projects[0]["latest_run"])
        self.assertEqual(projects[1]["runs_count"], 3)
        self.assertEqual(projects[1]["latest_run"]["run_id"], 1901)  # newest finished run
        self.assertEqual(projects[1]["last_failed_run"]["run_id"], 1902)

    def test_parallel_keeps_order_waits_for_all_and_raises(self):
        self.assertEqual(supabase_db._parallel(*(lambda i=i: i for i in range(30))), list(range(30)))
        done = []

        def fail():
            raise ValueError("no")

        with self.assertRaises(ValueError):
            supabase_db._parallel(fail, lambda: done.append(1), lambda: done.append(2))
        self.assertEqual(sorted(done), [1, 2])


class SharedClient(unittest.TestCase):
    """The real HTTP code against a local server."""

    def setUp(self):
        self.requests = requests = []

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def reply(self):
                body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
                requests.append(
                    (self.command, self.path, dict(self.headers), body, self.client_address)
                )
                status, answer = 200, b'{"id": "u"}'
                if self.path.endswith("/logout"):
                    status, answer = 204, b""
                elif self.headers.get("Authorization") == "Bearer bad":
                    status, answer = 403, b'{"msg": "invalid JWT"}'
                elif self.path.startswith("/rest/"):
                    status, answer = 201, b""
                self.send_response(status)
                self.send_header("Set-Cookie", "session=someone; Path=/")
                if status != 204:
                    self.send_header("Content-Length", str(len(answer)))
                self.end_headers()
                self.wfile.write(answer)

            do_GET = do_POST = reply

            def log_message(self, *args):
                pass

        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        server.daemon_threads = True
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.enterContext(mock.patch.dict("os.environ", {
            "SUPABASE_URL": f"http://127.0.0.1:{server.server_port}",
            "SUPABASE_PUBLISHABLE_KEY": "public", "SUPABASE_SERVICE_KEY": "service",
        }))
        self.enterContext(mock.patch.object(_http, "_client", None))
        self.enterContext(mock.patch.object(supabase_db, "_client_cache", None))
        self.addCleanup(lambda: _http.shared_http_client().close())

    def test_connection_is_reused_without_remembering_the_user(self):
        self.assertEqual(auth.current_user("one"), {"id": "u"})
        auth.current_user("two")
        supabase_db._insert_only("metric", [{"name": "a", "value": 1}])
        auth.current_user("three")

        self.assertEqual(len({r[4] for r in self.requests}), 1, "opened more than one connection")
        self.assertFalse([r for r in self.requests if "cookie" in map(str.lower, r[2])])
        sent = [{k.lower(): v for k, v in r[2].items()} for r in self.requests]
        self.assertEqual(
            [h["authorization"] for h in sent],
            ["Bearer one", "Bearer two", "Bearer service", "Bearer three"],
        )
        self.assertIn("return=minimal", sent[2]["prefer"])

    def test_auth_errors_and_empty_answers(self):
        with self.assertRaises(HTTPException) as caught:
            auth.current_user("bad")
        self.assertEqual((caught.exception.status_code, caught.exception.detail), (403, "invalid JWT"))
        self.assertEqual(auth.supabase_request("logout", method="POST", access_token="one"), {})

    def test_unreachable_auth_service_is_503(self):
        with mock.patch.dict("os.environ", {"SUPABASE_URL": "http://127.0.0.1:9"}):
            with self.assertRaises(HTTPException) as caught:
                auth.current_user("one")
        self.assertEqual(caught.exception.status_code, 503)
