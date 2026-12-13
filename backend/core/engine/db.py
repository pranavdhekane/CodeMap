"""Storage dispatcher – routes to SQLite (local mode) or Supabase (cloud mode)."""

import os
from contextvars import ContextVar

_current_user_id: ContextVar[str | None] = ContextVar("current_user_id", default=None)


def set_user_context(user_id: str | None) -> None:
    _current_user_id.set(user_id)


def get_user_id() -> str | None:
    return _current_user_id.get()


def _use_supabase() -> bool:
    """Cloud history must use shared storage, never silently fall back to SQLite."""
    local_flag = os.getenv("RUN_LOCAL", "").strip().lower()
    if local_flag in ("true", "1", "yes", "on"):
        return False
    if os.getenv("CODEMAP_MODE", "").strip().lower() == "local":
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


def create_project(name: str, description, repo_url) -> int:
    return _backend().create_project(name, description, repo_url)


def get_project(project_id: int):
    return _backend().get_project(project_id)


def list_projects() -> list:
    return _backend().list_projects()


def delete_project(project_id: int) -> bool:
    return _backend().delete_project(project_id)


def create_run(project_id: int, commit_hash) -> int:
    return _backend().create_run(project_id, commit_hash)


def set_status(run_id: int, status: str) -> None:
    _backend().set_status(run_id, status)


def save_results(run_id: int, output) -> None:
    _backend().save_results(run_id, output)


def get_run(run_id: int):
    return _backend().get_run(run_id)
