"""SQLite storage that follows the Miro ER design (plain sqlite3).

Tables: project, analysis_run, file, symbol, signature_item, metric, edge,
finding, finding_symbol.
"""

import json
import os
import sqlite3
import sys

from ._db_common import build_project_runs_meta, normalize_repo_url, utc_now_iso

if getattr(sys, "frozen", False):
    DEFAULT_DB = os.path.join(os.path.dirname(sys.executable), "codemap.db")
else:
    DEFAULT_DB = os.path.join(os.path.dirname(__file__), "..", "..", "codemap.db")


def _db_path() -> str:
    return os.getenv("CODEMAP_DB", DEFAULT_DB)


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(_db_path())
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


_now = utc_now_iso
_normalize_repo_url = normalize_repo_url


def init_db() -> None:
    """Create the tables if they do not exist yet."""
    conn = _connect()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS project (
            project_id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            description TEXT,
            repo_url TEXT,
            default_branch TEXT
        );
        CREATE TABLE IF NOT EXISTS analysis_run (
            run_id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id INTEGER NOT NULL REFERENCES project(project_id),
            commit_hash TEXT,
            scanned_at TEXT NOT NULL,
            status TEXT NOT NULL,
            branch TEXT,
            trigger_source TEXT NOT NULL DEFAULT 'manual',
            git_ref TEXT,
            event_name TEXT
        );
        CREATE TABLE IF NOT EXISTS file (
            file_id INTEGER PRIMARY KEY AUTOINCREMENT,
            run_id INTEGER NOT NULL REFERENCES analysis_run(run_id),
            path TEXT NOT NULL,
            language TEXT,
            content_hash TEXT
        );
        CREATE TABLE IF NOT EXISTS symbol (
            symbol_id INTEGER PRIMARY KEY AUTOINCREMENT,
            file_id INTEGER NOT NULL REFERENCES file(file_id),
            parent_symbol_id INTEGER REFERENCES symbol(symbol_id),
            stable_key TEXT NOT NULL,
            name TEXT NOT NULL,
            kind TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS signature_item (
            item_id INTEGER PRIMARY KEY AUTOINCREMENT,
            symbol_id INTEGER NOT NULL REFERENCES symbol(symbol_id),
            role TEXT NOT NULL,
            name TEXT,
            type TEXT,
            position INTEGER
        );
        CREATE TABLE IF NOT EXISTS metric (
            metric_id INTEGER PRIMARY KEY AUTOINCREMENT,
            symbol_id INTEGER NOT NULL REFERENCES symbol(symbol_id),
            name TEXT NOT NULL,
            value REAL NOT NULL
        );
        CREATE TABLE IF NOT EXISTS edge (
            edge_id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_symbol_id INTEGER NOT NULL REFERENCES symbol(symbol_id),
            target_symbol_id INTEGER REFERENCES symbol(symbol_id),
            kind TEXT NOT NULL,
            target_reference TEXT,
            resolution TEXT,
            confidence REAL
        );
        CREATE TABLE IF NOT EXISTS finding (
            finding_id INTEGER PRIMARY KEY AUTOINCREMENT,
            run_id INTEGER NOT NULL REFERENCES analysis_run(run_id),
            type TEXT NOT NULL,
            severity TEXT NOT NULL,
            certainty TEXT NOT NULL,
            description TEXT
        );
        CREATE TABLE IF NOT EXISTS finding_symbol (
            finding_id INTEGER NOT NULL REFERENCES finding(finding_id),
            symbol_id INTEGER NOT NULL REFERENCES symbol(symbol_id),
            PRIMARY KEY (finding_id, symbol_id)
        );
        """
    )
    _ensure_column(conn, "project", "default_branch", "TEXT")
    _ensure_column(conn, "analysis_run", "branch", "TEXT")
    _ensure_column(conn, "analysis_run", "trigger_source", "TEXT NOT NULL DEFAULT 'manual'")
    _ensure_column(conn, "analysis_run", "git_ref", "TEXT")
    _ensure_column(conn, "analysis_run", "event_name", "TEXT")
    # Mirrors backend/migrations/002_algorithm_details.sql (JSON is stored as text).
    for table, columns in {
        "analysis_run": {"algorithm": "TEXT", "algorithm_version": "TEXT", "summary": "TEXT"},
        "file": {"parse_error": "TEXT"},
        "symbol": {
            "start_line": "INTEGER", "end_line": "INTEGER", "docstring": "TEXT",
            "fingerprint": "TEXT", "details": "TEXT",
        },
        "edge": {"line": "INTEGER", "details": "TEXT"},
        "finding": {"details": "TEXT"},
    }.items():
        for column, definition in columns.items():
            _ensure_column(conn, table, column, definition)
    conn.executescript(
        """
        CREATE INDEX IF NOT EXISTS idx_file_run ON file (run_id);
        CREATE INDEX IF NOT EXISTS idx_symbol_file ON symbol (file_id);
        CREATE INDEX IF NOT EXISTS idx_symbol_parent ON symbol (parent_symbol_id);
        CREATE INDEX IF NOT EXISTS idx_signature_item_symbol ON signature_item (symbol_id);
        CREATE INDEX IF NOT EXISTS idx_metric_symbol ON metric (symbol_id);
        CREATE INDEX IF NOT EXISTS idx_edge_source ON edge (source_symbol_id);
        CREATE INDEX IF NOT EXISTS idx_edge_target ON edge (target_symbol_id);
        CREATE INDEX IF NOT EXISTS idx_finding_run ON finding (run_id);
        CREATE INDEX IF NOT EXISTS idx_finding_symbol_symbol ON finding_symbol (symbol_id);
        """
    )
    conn.commit()
    conn.close()


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, definition: str) -> None:
    cols = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


# ---------- projects ----------


def _summarize_run(conn: sqlite3.Connection, row: dict | sqlite3.Row) -> dict:
    run_dict = dict(row)
    run_id = run_dict["run_id"]

    files_count = conn.execute(
        "SELECT COUNT(*) FROM file WHERE run_id = ?", (run_id,)
    ).fetchone()[0]

    modules_count = conn.execute(
        "SELECT COUNT(*) FROM symbol s JOIN file f ON f.file_id = s.file_id"
        " WHERE f.run_id = ? AND s.kind = 'module'",
        (run_id,),
    ).fetchone()[0]

    symbols_count = conn.execute(
        "SELECT COUNT(*) FROM symbol s JOIN file f ON f.file_id = s.file_id"
        " WHERE f.run_id = ?",
        (run_id,),
    ).fetchone()[0]

    edges_count = conn.execute(
        "SELECT COUNT(*) FROM edge e JOIN symbol s ON s.symbol_id = e.source_symbol_id"
        " JOIN file f ON f.file_id = s.file_id WHERE f.run_id = ?",
        (run_id,),
    ).fetchone()[0]

    cycles_count = conn.execute(
        "SELECT COUNT(*) FROM finding WHERE run_id = ? AND type IN ('import_cycle', 'call_cycle')",
        (run_id,),
    ).fetchone()[0]

    cycle_row = conn.execute(
        "SELECT description FROM finding WHERE run_id = ? AND type IN ('import_cycle', 'call_cycle') LIMIT 1",
        (run_id,),
    ).fetchone()

    run_dict["files_count"] = files_count
    run_dict["modules_count"] = modules_count or files_count
    run_dict["symbols_count"] = symbols_count
    run_dict["edges_count"] = edges_count
    run_dict["cycles_count"] = cycles_count
    run_dict["cycle_note"] = cycle_row[0] if cycle_row else None
    return run_dict


def _attach_project_runs_meta(conn: sqlite3.Connection, project: dict) -> dict:
    project_id = project["project_id"]
    rows = conn.execute(
        "SELECT run_id, project_id, status, scanned_at, commit_hash,"
        " branch, trigger_source, git_ref, event_name, algorithm, algorithm_version"
        " FROM analysis_run WHERE project_id = ? ORDER BY run_id DESC",
        (project_id,),
    ).fetchall()
    return build_project_runs_meta(
        project,
        [dict(r) for r in rows],
        lambda row: _summarize_run(conn, row),
    )


def create_project(
    name: str,
    description: str | None,
    repo_url: str | None,
    default_branch: str | None = None,
) -> int:
    conn = _connect()
    cur = conn.execute(
        "INSERT INTO project (name, description, repo_url, default_branch) VALUES (?, ?, ?, ?)",
        (name, description, repo_url, default_branch),
    )
    conn.commit()
    project_id = cur.lastrowid
    conn.close()
    return project_id


def get_project(project_id: int) -> dict | None:
    conn = _connect()
    row = conn.execute("SELECT * FROM project WHERE project_id = ?", (project_id,)).fetchone()
    if not row:
        conn.close()
        return None
    res = _attach_project_runs_meta(conn, dict(row))
    conn.close()
    return res


def find_project_by_repo_url(repo_url: str) -> dict | None:
    target = _normalize_repo_url(repo_url)
    conn = _connect()
    rows = conn.execute(
        "SELECT * FROM project WHERE repo_url IS NOT NULL ORDER BY project_id DESC"
    ).fetchall()
    match = next(
        (r for r in rows if _normalize_repo_url(r["repo_url"]) == target),
        None,
    )
    if not match:
        conn.close()
        return None
    res = _attach_project_runs_meta(conn, dict(match))
    conn.close()
    return res


def update_project_default_branch(project_id: int, default_branch: str | None) -> bool:
    conn = _connect()
    cur = conn.execute(
        "UPDATE project SET default_branch = ? WHERE project_id = ?",
        (default_branch, project_id),
    )
    conn.commit()
    updated = cur.rowcount > 0
    conn.close()
    return updated


def list_projects() -> list[dict]:
    conn = _connect()
    rows = conn.execute("SELECT * FROM project ORDER BY project_id DESC").fetchall()
    results = [_attach_project_runs_meta(conn, dict(r)) for r in rows]
    conn.close()
    return results


def delete_project(project_id: int) -> bool:
    conn = _connect()
    try:
        runs = conn.execute("SELECT run_id FROM analysis_run WHERE project_id = ?", (project_id,)).fetchall()
        for (run_id,) in runs:
            conn.execute(
                "DELETE FROM finding_symbol WHERE finding_id IN (SELECT finding_id FROM finding WHERE run_id = ?)",
                (run_id,),
            )
            conn.execute("DELETE FROM finding WHERE run_id = ?", (run_id,))
            conn.execute(
                "DELETE FROM edge WHERE source_symbol_id IN (SELECT s.symbol_id FROM symbol s JOIN file f ON f.file_id = s.file_id WHERE f.run_id = ?)",
                (run_id,),
            )
            conn.execute(
                "DELETE FROM signature_item WHERE symbol_id IN (SELECT s.symbol_id FROM symbol s JOIN file f ON f.file_id = s.file_id WHERE f.run_id = ?)",
                (run_id,),
            )
            conn.execute(
                "DELETE FROM metric WHERE symbol_id IN (SELECT s.symbol_id FROM symbol s JOIN file f ON f.file_id = s.file_id WHERE f.run_id = ?)",
                (run_id,),
            )
            conn.execute(
                "DELETE FROM symbol WHERE file_id IN (SELECT file_id FROM file WHERE run_id = ?)",
                (run_id,),
            )
            conn.execute("DELETE FROM file WHERE run_id = ?", (run_id,))
            conn.execute("DELETE FROM analysis_run WHERE run_id = ?", (run_id,))

        cur = conn.execute("DELETE FROM project WHERE project_id = ?", (project_id,))
        conn.commit()
        deleted = cur.rowcount > 0
    finally:
        conn.close()
    return deleted


# ---------- runs ----------

def create_run(
    project_id: int,
    commit_hash: str | None,
    branch: str | None = None,
    trigger_source: str = "manual",
    git_ref: str | None = None,
    event_name: str | None = None,
) -> int:
    conn = _connect()
    cur = conn.execute(
        "INSERT INTO analysis_run"
        " (project_id, commit_hash, scanned_at, status, branch, trigger_source, git_ref, event_name)"
        " VALUES (?, ?, ?, 'queued', ?, ?, ?, ?)",
        (project_id, commit_hash, _now(), branch, trigger_source, git_ref, event_name),
    )
    conn.commit()
    run_id = cur.lastrowid
    conn.close()
    return run_id


def list_runs(project_id: int) -> list[dict]:
    conn = _connect()
    rows = conn.execute(
        "SELECT run_id, project_id, status, scanned_at, commit_hash,"
        " branch, trigger_source, git_ref, event_name, algorithm, algorithm_version"
        " FROM analysis_run WHERE project_id = ? ORDER BY run_id DESC",
        (project_id,),
    ).fetchall()
    results = [_summarize_run(conn, r) for r in rows]
    conn.close()
    return results


def set_status(run_id: int, status: str) -> None:
    conn = _connect()
    conn.execute("UPDATE analysis_run SET status = ? WHERE run_id = ?", (status, run_id))
    conn.commit()
    conn.close()


def get_run_status(run_id: int) -> str | None:
    conn = _connect()
    row = conn.execute("SELECT status FROM analysis_run WHERE run_id = ?", (run_id,)).fetchone()
    conn.close()
    return row["status"] if row else None


def save_results(run_id: int, output) -> None:
    """Save everything from a validated AlgorithmOutput in ONE transaction,
    then mark the run 'done'. If anything fails, nothing is saved."""
    conn = _connect()
    try:
        key_to_id = {}
        parents = []  # (symbol_id, parent_key) filled in after all symbols exist

        for file in output.files:
            cur = conn.execute(
                "INSERT INTO file (run_id, path, language, content_hash, parse_error)"
                " VALUES (?, ?, ?, ?, ?)",
                (run_id, file.path, file.language, file.content_hash, file.parse_error),
            )
            file_id = cur.lastrowid

            for sym in file.symbols:
                cur = conn.execute(
                    "INSERT INTO symbol (file_id, stable_key, name, kind, start_line, end_line,"
                    " docstring, fingerprint, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (file_id, sym.stable_key, sym.name, sym.kind, sym.start_line, sym.end_line,
                     sym.docstring, sym.fingerprint, _dumps(sym.details)),
                )
                symbol_id = cur.lastrowid
                key_to_id[sym.stable_key] = symbol_id
                if sym.parent_key is not None:
                    parents.append((symbol_id, sym.parent_key))

                for item in sym.signature:
                    conn.execute(
                        "INSERT INTO signature_item (symbol_id, role, name, type, position)"
                        " VALUES (?, ?, ?, ?, ?)",
                        (symbol_id, item.role, item.name, item.type, item.position),
                    )
                for name, value in sym.metrics.items():
                    conn.execute(
                        "INSERT INTO metric (symbol_id, name, value) VALUES (?, ?, ?)",
                        (symbol_id, name, value),
                    )

        for symbol_id, parent_key in parents:
            conn.execute(
                "UPDATE symbol SET parent_symbol_id = ? WHERE symbol_id = ?",
                (key_to_id[parent_key], symbol_id),
            )

        for edge in output.edges:
            target_id = key_to_id[edge.target_key] if edge.target_key else None
            conn.execute(
                "INSERT INTO edge (source_symbol_id, target_symbol_id, kind,"
                " target_reference, resolution, confidence, line, details)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (key_to_id[edge.source_key], target_id, edge.kind,
                 edge.target_reference, edge.resolution, edge.confidence, edge.line,
                 _dumps(edge.details)),
            )

        for finding in output.findings:
            cur = conn.execute(
                "INSERT INTO finding (run_id, type, severity, certainty, description, details)"
                " VALUES (?, ?, ?, ?, ?, ?)",
                (run_id, finding.type, finding.severity, finding.certainty,
                 finding.description, _dumps(finding.details)),
            )
            for key in sorted(set(finding.symbol_keys)):
                conn.execute(
                    "INSERT INTO finding_symbol (finding_id, symbol_id) VALUES (?, ?)",
                    (cur.lastrowid, key_to_id[key]),
                )

        conn.execute(
            "UPDATE analysis_run SET status = 'done', algorithm = ?, algorithm_version = ?,"
            " summary = ? WHERE run_id = ?",
            (output.algorithm, output.version, _dumps(output.summary), run_id),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _loads(value: str | None):
    return json.loads(value) if value else None


def _dumps(value) -> str | None:
    return None if value is None else json.dumps(value, ensure_ascii=False)


def get_run(run_id: int) -> dict | None:
    """Return the run with its files, symbols (with metrics), edges and findings."""
    conn = _connect()
    run = conn.execute("SELECT * FROM analysis_run WHERE run_id = ?", (run_id,)).fetchone()
    if run is None:
        conn.close()
        return None
    result = dict(run)
    result["summary"] = _loads(result["summary"])

    result["files"] = [
        dict(r)
        for r in conn.execute(
            "SELECT file_id, path, language, content_hash, parse_error FROM file"
            " WHERE run_id = ? ORDER BY file_id", (run_id,))
    ]

    metrics: dict[int, dict] = {}
    for r in conn.execute(
        "SELECT m.symbol_id, m.name, m.value FROM metric m"
        " JOIN symbol s ON s.symbol_id = m.symbol_id JOIN file f ON f.file_id = s.file_id"
        " WHERE f.run_id = ? ORDER BY m.metric_id", (run_id,)):
        metrics.setdefault(r["symbol_id"], {})[r["name"]] = r["value"]

    signatures: dict[int, list] = {}
    for r in conn.execute(
        "SELECT i.symbol_id, i.role, i.name, i.type, i.position FROM signature_item i"
        " JOIN symbol s ON s.symbol_id = i.symbol_id JOIN file f ON f.file_id = s.file_id"
        " WHERE f.run_id = ? ORDER BY i.item_id", (run_id,)):
        item = dict(r)
        signatures.setdefault(item.pop("symbol_id"), []).append(item)

    symbols = []
    for r in conn.execute(
        "SELECT s.symbol_id, s.stable_key, s.name, s.kind, s.start_line, s.end_line,"
        " s.docstring, s.fingerprint, s.details, f.path AS file,"
        " p.stable_key AS parent_key FROM symbol s"
        " JOIN file f ON f.file_id = s.file_id"
        " LEFT JOIN symbol p ON p.symbol_id = s.parent_symbol_id"
        " WHERE f.run_id = ? ORDER BY s.file_id, s.start_line, s.symbol_id", (run_id,)):
        sym = dict(r)
        symbol_id = sym.pop("symbol_id")
        sym["details"] = _loads(sym["details"])
        sym["metrics"] = metrics.get(symbol_id, {})
        sym["signature"] = signatures.get(symbol_id, [])
        symbols.append(sym)
    result["symbols"] = symbols

    result["edges"] = [
        {**dict(r), "details": _loads(r["details"])}
        for r in conn.execute(
            "SELECT s.stable_key AS source, t.stable_key AS target, e.kind,"
            " e.target_reference, e.resolution, e.confidence, e.line, e.details FROM edge e"
            " JOIN symbol s ON s.symbol_id = e.source_symbol_id"
            " JOIN file f ON f.file_id = s.file_id"
            " LEFT JOIN symbol t ON t.symbol_id = e.target_symbol_id"
            " WHERE f.run_id = ? ORDER BY e.edge_id", (run_id,))
    ]

    finding_symbols: dict[int, list] = {}
    for r in conn.execute(
        "SELECT fs.finding_id, s.stable_key FROM finding_symbol fs"
        " JOIN finding f ON f.finding_id = fs.finding_id"
        " JOIN symbol s ON s.symbol_id = fs.symbol_id"
        " WHERE f.run_id = ? ORDER BY s.symbol_id", (run_id,)):
        finding_symbols.setdefault(r["finding_id"], []).append(r["stable_key"])
    result["findings"] = [
        {
            **dict(r),
            "details": _loads(r["details"]),
            "symbols": finding_symbols.get(r["finding_id"], []),
        }
        for r in conn.execute(
            "SELECT finding_id, type, severity, certainty, description, details FROM finding"
            " WHERE run_id = ? ORDER BY finding_id", (run_id,))
    ]

    conn.close()
    return result
