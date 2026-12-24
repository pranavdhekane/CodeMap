"""One pooled HTTP client for every Supabase call (auth and database).

Opening a new TLS connection costs several round trips, so connections are shared and reused.
"""

import threading
from http.cookiejar import CookieJar, DefaultCookiePolicy

_lock = threading.Lock()
_client = None


def shared_http_client():
    """The process-wide httpx client. httpx is imported here because local mode never needs it."""
    global _client
    with _lock:
        if _client is None:
            import httpx

            _client = httpx.Client(
                # HTTP/1.1: each thread gets its own connection instead of sharing one HTTP/2 stream.
                http2=False,
                timeout=httpx.Timeout(120, connect=10),
                limits=httpx.Limits(
                    max_connections=10, max_keepalive_connections=10, keepalive_expiry=20
                ),
                follow_redirects=True,
                # The client serves every user, so it must never remember cookies.
                cookies=CookieJar(policy=DefaultCookiePolicy(allowed_domains=[])),
            )
        return _client
