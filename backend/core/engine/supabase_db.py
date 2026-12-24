"""Supabase PostgREST storage backend – mirrors sqlite_db.py interface."""

import os
import re
import threading
from concurrent.futures import ThreadPoolExecutor
from contextvars import ContextVar
from datetime import datetime, timezone

from supabase import Client, ClientOptions, create_client

from ._db_common import build_project_runs_meta, doc_summary, normalize_repo_url, utc_now_iso
from ._http import shared_http_client

_UUID_RE = re.compile(
    r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', re.IGNORECASE
)


def _uuid(val: str | None) -> str | None:
    """Return val if it is a valid UUID, otherwise None."""
    return val if (val and _UUID_RE.match(val)) else None

_client_cache: Client | None = None
_client_lock = threading.Lock()
_current_user_id: ContextVar[str | None] = ContextVar("current_user_id", default=None)


def set_user_context(user_id: str | None) -> None:
    _current_user_id.set(user_id)


def get_user_id() -> str | None:
    return _current_user_id.get()


def _require_user_id() -> str:
    """Cloud records must always belong to an authenticated account."""
    user_id = _uuid(get_user_id())
    if user_id is None:
        raise ValueError("A valid authenticated user ID is required for cloud storage")
    return user_id


def _client() -> Client:
    global _client_cache
    with _client_lock:
        if _client_cache is None:
            url = os.getenv("SUPABASE_URL", "").strip()
            key = os.getenv("SUPABASE_SERVICE_KEY", "").strip()
            if not url or not key:
                raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_KEY must be set")
            _client_cache = create_client(
                url, key, options=ClientOptions(httpx_client=shared_http_client())
            )
        return _client_cache


_now = utc_now_iso
_normalize_repo_url = normalize_repo_url

_PAGE = 1000  # Supabase returns at most 1,000 rows per request by default
_ID_CHUNK = 80  # ids per `in` filter: short URLs, and usually one page of rows per chunk
_DELETE_CHUNK = 200  # deletes return no pages, so bigger batches are cheaper
_INSERT_CHUNK = 500
_WORKERS = 8  # requests sent at the same time

# Everything but `summary` (it holds the dossier): lists only need the counts inside it.
_RUN_LIST_COLUMNS = (
    "run_id, project_id, status, scanned_at, commit_hash, branch, trigger_source, git_ref,"
    " event_name, algorithm, algorithm_version, counts:summary->counts"
)


def _chunks(items: list, size: int):
    return (items[i:i + size] for i in range(0, len(items), size))


def _parallel(*jobs) -> list:
    """Run independent jobs at the same time; results in order. Waits for all, then raises any error.

    Jobs run in other threads, so they must not read the user context."""
    if len(jobs) < 2:
        return [job() for job in jobs]
    with ThreadPoolExecutor(max_workers=_WORKERS) as pool:
        futures = [pool.submit(job) for job in jobs]
    return [future.result() for future in futures]


def _select_all(table: str, columns: str, order: str, apply_filter) -> list[dict]:
    """Every matching row, page by page. `order` (one or more columns, comma separated) must be
    unique so pages do not overlap."""
    rows: list[dict] = []
    while True:
        query = apply_filter(_client().table(table).select(columns))
        for column in order.split(","):
            query = query.order(column)
        page = query.range(len(rows), len(rows) + _PAGE - 1).execute().data
        rows += page
        if len(page) < _PAGE:
            return rows


def _select_in(table: str, columns: str, order: str, key: str, ids: list[int]) -> list[dict]:
    pages = _parallel(*(
        lambda c=chunk: _select_all(table, columns, order, lambda q: q.in_(key, c))
        for chunk in _chunks(ids, _ID_CHUNK)
    ))
    return [row for page in pages for row in page]


def _delete_in(table: str, key: str, ids: list[int]) -> None:
    for chunk in _chunks(ids, _DELETE_CHUNK):
        _client().table(table).delete().in_(key, chunk).execute()


def _insert_only(table: str, rows: list[dict]) -> None:
    """Insert in batches without sending the saved rows back."""
    for chunk in _chunks(rows, _INSERT_CHUNK):
        _client().table(table).insert(chunk, returning="minimal").execute()


def _insert_all(table: str, rows: list[dict]) -> list[dict]:
    """Insert in batches; returns the saved rows in the same order."""
    saved: list[dict] = []
    for chunk in _chunks(rows, _INSERT_CHUNK):
        saved += _client().table(table).insert(chunk).execute().data
    return saved


def init_db() -> None:
    """No-op: Supabase tables are managed via the Supabase dashboard."""
    pass


# ---------- projects ----------


def _parse_iso(value: str | None) -> datetime | None:
    if not value:
        return None
    normalized = value[:-1] + "+00:00" if value.endswith("Z") else value
    try:
        dt = datetime.fromisoformat(normalized)
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _summarize_run(run_row: dict) -> dict:
    run = dict(run_row)
    run_id = run["run_id"]
    run.pop("summary", None)
    counts = run.pop("counts", None)
    if counts:
        return {**run, **counts}

    # Runs saved before summaries existed: count the rows.
    files = _select_all("file", "file_id", "file_id", lambda q: q.eq("run_id", run_id))
    symbols = _select_in(
        "symbol", "symbol_id, kind", "symbol_id", "file_id", [f["file_id"] for f in files]
    )
    edges_count = sum(
        _client().table("edge").select("edge_id", count="exact", head=True)
        .in_("source_symbol_id", chunk).execute().count or 0
        for chunk in _chunks([x["symbol_id"] for x in symbols], _ID_CHUNK)
    )
    cycles = _select_all(
        "finding", "finding_id, type, description", "finding_id",
        lambda q: q.eq("run_id", run_id).in_("type", ["import_cycle", "call_cycle"]),
    )
    modules_count = sum(1 for x in symbols if x["kind"] == "module")
    run["files_count"] = len(files)
    run["modules_count"] = modules_count or len(files)
    run["symbols_count"] = len(symbols)
    run["edges_count"] = edges_count
    run["cycles_count"] = len(cycles)
    run["cycle_note"] = cycles[0]["description"] if cycles else None
    return run


def _attach_project_runs_meta(project: dict) -> dict:
    c = _client()
    project_id = project["project_id"]
    runs_res = (
        c.table("analysis_run")
        .select(_RUN_LIST_COLUMNS)
        .eq("project_id", project_id)
        .order("run_id", desc=True)
        .execute()
    )
    return build_project_runs_meta(project, runs_res.data or [], _summarize_run)


def create_project(
    name: str,
    description: str | None,
    repo_url: str | None,
    default_branch: str | None = None,
) -> int:
    user_id = _require_user_id()
    c = _client()
    payload = {
        "name": name,
        "description": description,
        "repo_url": repo_url,
        "user_id": user_id,
    }
    if default_branch is not None:
        payload["default_branch"] = default_branch
    res = c.table("project").insert(payload).execute()
    return res.data[0]["project_id"]


def _owns_project(project_id: int) -> bool:
    """Whether the project exists and belongs to the current user (without loading its runs)."""
    res = (
        _client().table("project").select("project_id")
        .eq("project_id", project_id).eq("user_id", _require_user_id()).execute()
    )
    return bool(res.data)


def get_project(project_id: int) -> dict | None:
    c = _client()
    res = c.table("project").select("*").eq("project_id", project_id).eq("user_id", _require_user_id()).execute()
    if not res.data:
        return None
    return _attach_project_runs_meta(dict(res.data[0]))


def find_project_by_repo_url(repo_url: str) -> dict | None:
    target = _normalize_repo_url(repo_url)
    c = _client()
    res = c.table("project").select("*").eq("user_id", _require_user_id()).order("project_id", desc=True).execute()
    match = next(
        (r for r in res.data if r.get("repo_url") and _normalize_repo_url(r["repo_url"]) == target),
        None,
    )
    if not match:
        return None
    return _attach_project_runs_meta(dict(match))


def update_project_default_branch(project_id: int, default_branch: str | None) -> bool:
    c = _client()
    res = (
        c.table("project")
        .update({"default_branch": default_branch})
        .eq("project_id", project_id)
        .eq("user_id", _require_user_id())
        .execute()
    )
    return len(res.data) > 0


def list_projects() -> list[dict]:
    c = _client()
    query = c.table("project").select("*").eq("user_id", _require_user_id()).order("project_id", desc=True)
    res = query.execute()
    # One query for the runs of every project, not one per project.
    runs: dict[int, list[dict]] = {row["project_id"]: [] for row in res.data}
    for run in _select_in("analysis_run", _RUN_LIST_COLUMNS, "run_id", "project_id", list(runs)):
        runs[run["project_id"]].append(run)
    return [
        build_project_runs_meta(
            dict(row),
            sorted(runs[row["project_id"]], key=lambda r: r["run_id"], reverse=True),
            _summarize_run,
        )
        for row in res.data
    ]


def delete_project(project_id: int) -> bool:
    if not _owns_project(project_id):
        return False
    c = _client()

    runs = c.table("analysis_run").select("run_id").eq("project_id", project_id).execute()
    for row in runs.data:
        run_id = row["run_id"]
        files = _select_all("file", "file_id", "file_id", lambda q, r=run_id: q.eq("run_id", r))
        file_ids = [f["file_id"] for f in files]
        symbols = _select_in("symbol", "symbol_id", "symbol_id", "file_id", file_ids)
        # Children are saved after their parents, so newest first never breaks parent_symbol_id.
        symbol_ids = sorted((x["symbol_id"] for x in symbols), reverse=True)

        _parallel(
            lambda: _delete_in("finding_symbol", "symbol_id", symbol_ids),
            lambda: _delete_in("edge", "source_symbol_id", symbol_ids),
            lambda: _delete_in("signature_item", "symbol_id", symbol_ids),
            lambda: _delete_in("metric", "symbol_id", symbol_ids),
        )
        _delete_in("symbol", "symbol_id", symbol_ids)
        _delete_in("file", "file_id", file_ids)
        c.table("finding").delete().eq("run_id", run_id).execute()
        c.table("analysis_run").delete().eq("run_id", run_id).execute()

    res = c.table("project").delete().eq("project_id", project_id).eq("user_id", _require_user_id()).execute()
    return len(res.data) > 0


# ---------- runs ----------

def create_run(
    project_id: int,
    commit_hash: str | None,
    branch: str | None = None,
    trigger_source: str = "manual",
    git_ref: str | None = None,
    event_name: str | None = None,
) -> int:
    user_id = _require_user_id()
    if not _owns_project(project_id):
        raise ValueError("Project not found")
    c = _client()
    payload = {
        "project_id": project_id,
        "commit_hash": commit_hash,
        "scanned_at": _now(),
        "status": "queued",
        "user_id": user_id,
        "branch": branch,
        "trigger_source": trigger_source,
        "git_ref": git_ref,
        "event_name": event_name,
    }
    res = c.table("analysis_run").insert(payload).execute()
    return res.data[0]["run_id"]


def list_runs(project_id: int) -> list[dict]:
    if not _owns_project(project_id):
        return []
    c = _client()
    runs_res = (
        c.table("analysis_run")
        .select(_RUN_LIST_COLUMNS)
        .eq("project_id", project_id)
        .order("run_id", desc=True)
        .execute()
    )
    return [_summarize_run(row) for row in (runs_res.data or [])]


def set_status(run_id: int, status: str) -> None:
    _client().table("analysis_run").update({"status": status}).eq("run_id", run_id).execute()


def get_run_status(run_id: int) -> str | None:
    res = _client().table("analysis_run").select("status").eq("run_id", run_id).execute()
    return res.data[0]["status"] if res.data else None


def save_results(run_id: int, output) -> None:
    files = _insert_all("file", [
        {
            "run_id": run_id,
            "path": file.path,
            "language": file.language,
            "content_hash": file.content_hash,
            "parse_error": file.parse_error,
        }
        for file in output.files
    ])

    # Parents before children, one batch per nesting level, so parent_symbol_id is known on insert.
    key_to_id: dict[str, int] = {}
    pending = [(row["file_id"], sym) for row, file in zip(files, output.files) for sym in file.symbols]
    while pending:
        ready = [p for p in pending if p[1].parent_key is None or p[1].parent_key in key_to_id]
        if not ready:
            raise ValueError("Symbols contain each other in a loop")
        waiting = [p for p in pending if not (p[1].parent_key is None or p[1].parent_key in key_to_id)]
        saved = _insert_all("symbol", [
            {
                "file_id": file_id,
                "parent_symbol_id": key_to_id.get(sym.parent_key),
                "stable_key": sym.stable_key,
                "name": sym.name,
                "kind": sym.kind,
                "start_line": sym.start_line,
                "end_line": sym.end_line,
                # Docstrings are source text: cloud storage only keeps a one-line summary.
                "docstring": doc_summary(sym.docstring),
                "fingerprint": sym.fingerprint,
                "details": sym.details,
            }
            for file_id, sym in ready
        ])
        key_to_id.update((row["stable_key"], row["symbol_id"]) for row in saved)
        pending = waiting

    symbols = [sym for file in output.files for sym in file.symbols]
    signature_rows = [
        {
            "symbol_id": key_to_id[sym.stable_key],
            "role": item.role,
            "name": item.name,
            "type": item.type,
            "position": item.position,
        }
        for sym in symbols
        for item in sym.signature
    ]
    metric_rows = [
        {"symbol_id": key_to_id[sym.stable_key], "name": name, "value": value}
        for sym in symbols
        for name, value in sym.metrics.items()
    ]
    edge_rows = [
        {
            "source_symbol_id": key_to_id[e.source_key],
            "target_symbol_id": key_to_id[e.target_key] if e.target_key else None,
            "kind": e.kind,
            "target_reference": e.target_reference,
            "resolution": e.resolution,
            "confidence": e.confidence,
            "line": e.line,
            "details": e.details,
        }
        for e in output.edges
    ]
    finding_rows = [
        {
            "run_id": run_id,
            "type": f.type,
            "severity": f.severity,
            "certainty": f.certainty,
            "description": f.description,
            "details": f.details,
        }
        for f in output.findings
    ]
    # These tables only depend on the symbols, so they are saved at the same time. Batches of one
    # table stay in order because rows are read back by id.
    *_, findings = _parallel(
        lambda: _insert_only("signature_item", signature_rows),
        lambda: _insert_only("metric", metric_rows),
        lambda: _insert_only("edge", edge_rows),
        lambda: _insert_all("finding", finding_rows),
    )
    _insert_only("finding_symbol", [
        {"finding_id": row["finding_id"], "symbol_id": key_to_id[key]}
        for row, f in zip(findings, output.findings)
        for key in sorted(set(f.symbol_keys))
    ])

    _client().table("analysis_run").update({
        "status": "done",
        "algorithm": output.algorithm,
        "algorithm_version": output.version,
        "summary": output.summary,
    }).eq("run_id", run_id).execute()


def get_run(run_id: int) -> dict | None:
    c = _client()

    run_res = c.table("analysis_run").select("*").eq("run_id", run_id).execute()
    if not run_res.data:
        return None
    result = dict(run_res.data[0])
    # Authorize through the parent project, including older runs whose user_id
    # was never populated.
    if not _owns_project(result["project_id"]):
        return None

    files = _select_all(
        "file", "file_id, path, language, content_hash, parse_error", "file_id",
        lambda q: q.eq("run_id", run_id),
    )
    result["files"] = files
    file_path = {f["file_id"]: f["path"] for f in files}

    rows = _select_in(
        "symbol",
        "symbol_id, stable_key, name, kind, file_id, parent_symbol_id,"
        " start_line, end_line, docstring, fingerprint, details",
        "symbol_id", "file_id", list(file_path),
    )
    rows.sort(key=lambda r: (r["file_id"], r.get("start_line") or 0, r["symbol_id"]))  # source order
    keys: dict[int, str] = {r["symbol_id"]: r["stable_key"] for r in rows}
    symbol_ids = list(keys)

    def load_findings() -> tuple[list[dict], list[dict]]:
        found = _select_all(
            "finding", "finding_id, type, severity, certainty, description, details", "finding_id",
            lambda q: q.eq("run_id", run_id),
        )
        return found, _select_in(
            "finding_symbol", "finding_id, symbol_id", "finding_id,symbol_id",
            "finding_id", [f["finding_id"] for f in found],
        )

    metric_rows, signature_rows, edge_rows, (findings, finding_links) = _parallel(
        lambda: _select_in(
            "metric", "metric_id, symbol_id, name, value", "metric_id", "symbol_id", symbol_ids,
        ),
        lambda: _select_in(
            "signature_item", "item_id, symbol_id, role, name, type, position", "item_id",
            "symbol_id", symbol_ids,
        ),
        lambda: _select_in(
            "edge",
            "edge_id, source_symbol_id, target_symbol_id, kind, target_reference, resolution,"
            " confidence, line, details",
            "edge_id", "source_symbol_id", symbol_ids,
        ),
        load_findings,
    )

    metrics: dict[int, dict] = {}
    for m in metric_rows:
        metrics.setdefault(m["symbol_id"], {})[m["name"]] = m["value"]
    signatures: dict[int, list] = {}
    for item in signature_rows:
        signatures.setdefault(item["symbol_id"], []).append(
            {k: item[k] for k in ("role", "name", "type", "position")}
        )

    result["symbols"] = [
        {
            "stable_key": r["stable_key"],
            "name": r["name"],
            "kind": r["kind"],
            "file": file_path.get(r["file_id"], ""),
            "parent_key": keys.get(r.get("parent_symbol_id")),
            "start_line": r.get("start_line"),
            "end_line": r.get("end_line"),
            "docstring": r.get("docstring"),
            "fingerprint": r.get("fingerprint"),
            "details": r.get("details"),
            "metrics": metrics.get(r["symbol_id"], {}),
            "signature": signatures.get(r["symbol_id"], []),
        }
        for r in rows
    ]

    result["edges"] = [
        {
            "source": keys[e["source_symbol_id"]],
            "target": keys.get(e["target_symbol_id"]),
            "kind": e["kind"],
            "target_reference": e["target_reference"],
            "resolution": e["resolution"],
            "confidence": e["confidence"],
            "line": e.get("line"),
            "details": e.get("details"),
        }
        for e in edge_rows
    ]

    finding_symbols: dict[int, list[str]] = {}
    for link in finding_links:
        if link["symbol_id"] in keys:
            finding_symbols.setdefault(link["finding_id"], []).append(keys[link["symbol_id"]])
    result["findings"] = [
        {**f, "symbols": finding_symbols.get(f["finding_id"], [])} for f in findings
    ]
    return result


# ---------- API keys (cloud only) ----------

def create_api_key(
    name: str,
    key_prefix: str,
    key_hash: str,
    project_id: int | None = None,
    expires_at: str | None = None,
) -> dict:
    user_id = _require_user_id()
    if project_id is not None and get_project(project_id) is None:
        raise ValueError("Project not found")
    c = _client()
    res = c.table("api_key").insert({
        "user_id": user_id,
        "name": name,
        "key_prefix": key_prefix,
        "key_hash": key_hash,
        "project_id": project_id,
        "created_at": _now(),
        "expires_at": expires_at,
    }).execute()
    row = dict(res.data[0])
    row.pop("key_hash", None)
    return row


def list_api_keys() -> list[dict]:
    c = _client()
    res = (
        c.table("api_key")
        .select("api_key_id, user_id, name, key_prefix, project_id, created_at, last_used_at, expires_at, revoked_at")
        .eq("user_id", _require_user_id())
        .order("api_key_id", desc=True)
        .execute()
    )
    return [{k: v for k, v in r.items() if k != "key_hash"} for r in (res.data or [])]


def revoke_api_key(api_key_id: int) -> bool:
    c = _client()
    res = (
        c.table("api_key")
        .update({"revoked_at": _now()})
        .eq("api_key_id", api_key_id)
        .eq("user_id", _require_user_id())
        .execute()
    )
    return len(res.data) > 0


def lookup_api_key(key_hash: str) -> dict | None:
    """Resolve an active, unrevoked, unexpired API key hash and touch last_used_at."""
    c = _client()
    res = (
        c.table("api_key")
        .select("api_key_id, user_id, project_id, expires_at, revoked_at")
        .eq("key_hash", key_hash)
        .limit(1)
        .execute()
    )
    if not res.data:
        return None
    row = dict(res.data[0])
    if row.get("revoked_at"):
        return None
    expires_at = _parse_iso(row.get("expires_at"))
    if expires_at is not None and expires_at <= datetime.now(timezone.utc):
        return None
    c.table("api_key").update({"last_used_at": _now()}).eq("api_key_id", row["api_key_id"]).execute()
    return row
