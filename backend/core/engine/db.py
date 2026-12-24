"""Storage dispatcher – routes to SQLite (local mode) or Supabase (cloud mode)."""

import os
from contextvars import ContextVar

from ._db_common import is_local_mode

_current_user_id: ContextVar[str | None] = ContextVar("current_user_id", default=None)


def set_user_context(user_id: str | None) -> None:
    _current_user_id.set(user_id)


def get_user_id() -> str | None:
    return _current_user_id.get()


def _use_supabase() -> bool:
    """Cloud history must use shared storage, never silently fall back to SQLite."""
    if is_local_mode():
        return False
    if not os.getenv("SUPABASE_SERVICE_KEY", "").strip():
        raise RuntimeError("Cloud mode requires SUPABASE_SERVICE_KEY; set RUN_LOCAL=true for offline storage")
    return True


def _backend():
    if _use_supabase():
        import importlib
        mod = importlib.import_module(".supabase_db", package=__package__)
        mod.set_user_context(get_user_id())
        return mod
    else:
        from . import sqlite_db
        return sqlite_db


# --- public API (mirrors sqlite_db / supabase_db) ---

def init_db() -> None:
    _backend().init_db()


def create_project(
    name: str,
    description,
    repo_url,
    default_branch: str | None = None,
) -> int:
    return _backend().create_project(name, description, repo_url, default_branch)


def get_project(project_id: int):
    return _backend().get_project(project_id)


def find_project_by_repo_url(repo_url: str):
    return _backend().find_project_by_repo_url(repo_url)


def update_project_default_branch(project_id: int, default_branch: str | None) -> bool:
    return _backend().update_project_default_branch(project_id, default_branch)


def list_projects() -> list:
    return _backend().list_projects()


def delete_project(project_id: int) -> bool:
    return _backend().delete_project(project_id)


def create_run(
    project_id: int,
    commit_hash,
    branch: str | None = None,
    trigger_source: str = "manual",
    git_ref: str | None = None,
    event_name: str | None = None,
) -> int:
    return _backend().create_run(
        project_id, commit_hash, branch, trigger_source, git_ref, event_name
    )


def list_runs(project_id: int) -> list:
    return _backend().list_runs(project_id)


def set_status(run_id: int, status: str) -> None:
    _backend().set_status(run_id, status)


def get_run_status(run_id: int) -> str | None:
    return _backend().get_run_status(run_id)


def save_results(run_id: int, output) -> None:
    _backend().save_results(run_id, output)


def get_run(run_id: int):
    return _backend().get_run(run_id)


def create_api_key(
    name: str,
    key_prefix: str,
    key_hash: str,
    project_id: int | None = None,
    expires_at: str | None = None,
) -> dict:
    return _backend().create_api_key(name, key_prefix, key_hash, project_id, expires_at)


def list_api_keys() -> list:
    return _backend().list_api_keys()


def revoke_api_key(api_key_id: int) -> bool:
    return _backend().revoke_api_key(api_key_id)


def lookup_api_key(key_hash: str):
    return _backend().lookup_api_key(key_hash)
