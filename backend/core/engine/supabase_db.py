"""Supabase PostgREST storage backend – mirrors sqlite_db.py interface."""

import os
import re
from contextvars import ContextVar
from datetime import datetime, timezone

from supabase import Client, create_client

from ._db_common import build_project_runs_meta, normalize_repo_url, utc_now_iso

_UUID_RE = re.compile(
    r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', re.IGNORECASE
)


def _uuid(val: str | None) -> str | None:
    """Return val if it is a valid UUID, otherwise None."""
    return val if (val and _UUID_RE.match(val)) else None

_client_cache: Client | None = None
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
    if _client_cache is None:
        url = os.getenv("SUPABASE_URL", "").strip()
        key = os.getenv("SUPABASE_SERVICE_KEY", "").strip()
        if not url or not key:
            raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_KEY must be set")
        _client_cache = create_client(url, key)
    return _client_cache


_now = utc_now_iso
_normalize_repo_url = normalize_repo_url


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
    c = _client()
    run = dict(run_row)
    run_id = run["run_id"]

    files = c.table("file").select("file_id").eq("run_id", run_id).execute()
    file_ids = [f["file_id"] for f in files.data]
    files_count = len(file_ids)

    if file_ids:
        symbols = c.table("symbol").select("symbol_id, kind").in_("file_id", file_ids).execute()
        sym_data = symbols.data
    else:
        sym_data = []

    modules_count = sum(1 for s in sym_data if s["kind"] == "module")
    symbols_count = len(sym_data)

    symbol_ids = [s["symbol_id"] for s in sym_data]
    if symbol_ids:
        edges = c.table("edge").select("edge_id", count="exact").in_("source_symbol_id", symbol_ids).execute()
        edges_count = edges.count or 0
    else:
        edges_count = 0

    findings = c.table("finding").select("finding_id, type, description").eq("run_id", run_id).execute()
    cycles = [f for f in findings.data if f["type"] in ("import_cycle", "call_cycle")]
    cycles_count = len(cycles)
    cycle_note = cycles[0]["description"] if cycles else None

    run["files_count"] = files_count
    run["modules_count"] = modules_count or files_count
    run["symbols_count"] = symbols_count
    run["edges_count"] = edges_count
    run["cycles_count"] = cycles_count
    run["cycle_note"] = cycle_note
    return run


def _attach_project_runs_meta(project: dict) -> dict:
    c = _client()
    project_id = project["project_id"]
    runs_res = (
        c.table("analysis_run")
        .select("*")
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
    return [_attach_project_runs_meta(dict(row)) for row in res.data]


def delete_project(project_id: int) -> bool:
    if get_project(project_id) is None:
        return False
    c = _client()

    runs = c.table("analysis_run").select("run_id").eq("project_id", project_id).execute()
    for row in runs.data:
        run_id = row["run_id"]

        files = c.table("file").select("file_id").eq("run_id", run_id).execute()
        file_ids = [f["file_id"] for f in files.data]

        if file_ids:
            syms = c.table("symbol").select("symbol_id").in_("file_id", file_ids).execute()
            sym_ids = [s["symbol_id"] for s in syms.data]

            if sym_ids:
                # finding_symbol rows
                c.table("finding_symbol").delete().in_("symbol_id", sym_ids).execute()
                # edges
                c.table("edge").delete().in_("source_symbol_id", sym_ids).execute()
                # signature_item and metric
                c.table("signature_item").delete().in_("symbol_id", sym_ids).execute()
                c.table("metric").delete().in_("symbol_id", sym_ids).execute()
                c.table("symbol").delete().in_("symbol_id", sym_ids).execute()

            c.table("file").delete().in_("file_id", file_ids).execute()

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
    if get_project(project_id) is None:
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
    if get_project(project_id) is None:
        return []
    c = _client()
    runs_res = (
        c.table("analysis_run")
        .select("*")
        .eq("project_id", project_id)
        .order("run_id", desc=True)
        .execute()
    )
    return [_summarize_run(row) for row in (runs_res.data or [])]


def set_status(run_id: int, status: str) -> None:
    _client().table("analysis_run").update({"status": status}).eq("run_id", run_id).execute()


def save_results(run_id: int, output) -> None:
    c = _client()
    key_to_id: dict[str, int] = {}

    for file in output.files:
        file_res = c.table("file").insert({
            "run_id": run_id,
            "path": file.path,
            "language": file.language,
            "content_hash": file.content_hash,
        }).execute()
        file_id = file_res.data[0]["file_id"]

        if not file.symbols:
            continue

        # Batch insert all symbols for this file at once
        sym_rows = [
            {"file_id": file_id, "stable_key": s.stable_key, "name": s.name, "kind": s.kind}
            for s in file.symbols
        ]
        sym_res = c.table("symbol").insert(sym_rows).execute()
        for i, row in enumerate(sym_res.data):
            key_to_id[file.symbols[i].stable_key] = row["symbol_id"]

        # Batch insert signature items and metrics for this file's symbols
        sig_rows = []
        metric_rows = []
        for sym in file.symbols:
            sid = key_to_id[sym.stable_key]
            for item in sym.signature:
                sig_rows.append({
                    "symbol_id": sid, "role": item.role, "name": item.name,
                    "type": item.type, "position": item.position,
                })
            for name, value in sym.metrics.items():
                metric_rows.append({"symbol_id": sid, "name": name, "value": value})

        if sig_rows:
            c.table("signature_item").insert(sig_rows).execute()
        if metric_rows:
            c.table("metric").insert(metric_rows).execute()

    # Update parent_symbol_id for symbols that have a parent
    for file in output.files:
        for sym in file.symbols:
            if sym.parent_key is not None and sym.parent_key in key_to_id:
                c.table("symbol").update(
                    {"parent_symbol_id": key_to_id[sym.parent_key]}
                ).eq("symbol_id", key_to_id[sym.stable_key]).execute()

    # Batch insert edges
    if output.edges:
        edge_rows = [
            {
                "source_symbol_id": key_to_id[e.source_key],
                "target_symbol_id": key_to_id[e.target_key] if e.target_key else None,
                "kind": e.kind,
                "target_reference": e.target_reference,
                "resolution": e.resolution,
                "confidence": e.confidence,
            }
            for e in output.edges
        ]
        c.table("edge").insert(edge_rows).execute()

    # Findings (need individual IDs for finding_symbol junction)
    for finding in output.findings:
        f_res = c.table("finding").insert({
            "run_id": run_id,
            "type": finding.type,
            "severity": finding.severity,
            "certainty": finding.certainty,
            "description": finding.description,
        }).execute()
        finding_id = f_res.data[0]["finding_id"]

        if finding.symbol_keys:
            c.table("finding_symbol").insert([
                {"finding_id": finding_id, "symbol_id": key_to_id[k]}
                for k in sorted(set(finding.symbol_keys))
                if k in key_to_id
            ]).execute()

    c.table("analysis_run").update({"status": "done"}).eq("run_id", run_id).execute()


def get_run(run_id: int) -> dict | None:
    c = _client()

    run_res = c.table("analysis_run").select("*").eq("run_id", run_id).execute()
    if not run_res.data:
        return None
    result = dict(run_res.data[0])
    # Authorize through the parent project, including older runs whose user_id
    # was never populated.
    if get_project(result["project_id"]) is None:
        return None

    files_res = c.table("file").select("file_id, path, language, content_hash").eq("run_id", run_id).order("file_id").execute()
    result["files"] = [dict(r) for r in files_res.data]
    file_ids = [f["file_id"] for f in files_res.data]

    symbols = []
    if file_ids:
        sym_res = c.table("symbol").select(
            "symbol_id, stable_key, name, kind, file_id, parent_symbol_id"
        ).in_("file_id", file_ids).order("symbol_id").execute()

        # Build stable_key lookup and file_id → path lookup
        file_path = {f["file_id"]: f["path"] for f in files_res.data}
        sym_id_to_key: dict[int, str] = {s["symbol_id"]: s["stable_key"] for s in sym_res.data}
        sym_ids = [s["symbol_id"] for s in sym_res.data]

        # Fetch metrics and signature_items in batch
        metrics_map: dict[int, dict] = {}
        sig_map: dict[int, list] = {}
        if sym_ids:
            metrics_res = c.table("metric").select("symbol_id, name, value").in_("symbol_id", sym_ids).execute()
            for m in metrics_res.data:
                metrics_map.setdefault(m["symbol_id"], {})[m["name"]] = m["value"]

            sig_res = c.table("signature_item").select(
                "symbol_id, role, name, type, position"
            ).in_("symbol_id", sym_ids).order("item_id").execute()
            for item in sig_res.data:
                sig_map.setdefault(item["symbol_id"], []).append({
                    "role": item["role"], "name": item["name"],
                    "type": item["type"], "position": item["position"],
                })

        for s in sym_res.data:
            sid = s["symbol_id"]
            parent_id = s.get("parent_symbol_id")
            symbols.append({
                "stable_key": s["stable_key"],
                "name": s["name"],
                "kind": s["kind"],
                "file": file_path.get(s["file_id"], ""),
                "parent_key": sym_id_to_key.get(parent_id) if parent_id else None,
                "metrics": metrics_map.get(sid, {}),
                "signature": sig_map.get(sid, []),
            })

        # Edges (source must be one of this run's symbols)
        edges_res = c.table("edge").select(
            "source_symbol_id, target_symbol_id, kind, target_reference, resolution, confidence"
        ).in_("source_symbol_id", sym_ids).execute()
        result["edges"] = [
            {
                "source": sym_id_to_key.get(e["source_symbol_id"], ""),
                "target": sym_id_to_key.get(e["target_symbol_id"]) if e["target_symbol_id"] else None,
                "kind": e["kind"],
                "target_reference": e["target_reference"],
                "resolution": e["resolution"],
                "confidence": e["confidence"],
            }
            for e in edges_res.data
        ]
    else:
        result["edges"] = []

    result["symbols"] = symbols

    # Findings
    findings_res = c.table("finding").select(
        "finding_id, type, severity, certainty, description"
    ).eq("run_id", run_id).order("finding_id").execute()
    findings = []
    for f in findings_res.data:
        fid = f["finding_id"]
        fs_res = c.table("finding_symbol").select(
            "symbol_id"
        ).eq("finding_id", fid).execute()
        sym_keys = [sym_id_to_key.get(r["symbol_id"], "") for r in fs_res.data if r["symbol_id"] in sym_id_to_key]
        findings.append({**f, "symbols": sym_keys})
    result["findings"] = findings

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
