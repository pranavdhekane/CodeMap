"""Shared pure helpers for engine storage backends and config."""

import os
from datetime import datetime, timezone
from typing import Callable


def is_local_mode() -> bool:
    """Return whether CodeMap is configured to run in offline local mode."""
    val = os.getenv("RUN_LOCAL", "").strip().lower()
    if val in ("true", "1", "yes", "on"):
        return True
    mode = os.getenv("CODEMAP_MODE", "").strip().lower()
    return mode == "local"


def utc_now_iso() -> str:
    """Return the current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def normalize_repo_url(repo_url: str) -> str:
    """Normalize a repository URL for case-insensitive matching."""
    cleaned = repo_url.strip().rstrip("/")
    if cleaned.lower().endswith(".git"):
        cleaned = cleaned[:-4]
    return cleaned.lower()


def doc_summary(docstring: str | None, limit: int = 160) -> str | None:
    """First paragraph of a docstring on one line, cut at `limit` characters."""
    if not docstring or not docstring.strip():
        return None
    text = " ".join(docstring.strip().split("\n\n")[0].split())
    return text if len(text) <= limit else text[: limit - 3].rsplit(" ", 1)[0] + "..."


def build_project_runs_meta(
    project: dict,
    rows: list[dict],
    summarize_run: Callable[[dict], dict],
) -> dict:
    """Attach run count, branch list, latest done run, and last failed attempt."""
    project["runs_count"] = len(rows)

    branches: list[str] = []
    if project.get("default_branch"):
        branches.append(project["default_branch"])
    for row in rows:
        branch = row.get("branch")
        if branch and branch not in branches:
            branches.append(branch)
    project["branches"] = branches

    if not rows:
        project["latest_run"] = None
        project["last_failed_run"] = None
        return project

    done_row = next((row for row in rows if row.get("status") == "done"), None)
    selected = done_row or rows[0]
    project["latest_run"] = summarize_run(selected)

    newest = rows[0]
    if newest.get("status") == "failed" and newest["run_id"] != selected["run_id"]:
        project["last_failed_run"] = {
            "run_id": newest["run_id"],
            "scanned_at": newest.get("scanned_at"),
            "branch": newest.get("branch"),
            "trigger_source": newest.get("trigger_source"),
        }
    else:
        project["last_failed_run"] = None
    return project
