"""API endpoints for projects and for running algorithms through the engine."""

import hashlib
import os
import secrets
import tempfile
from typing import Annotated, Any
from uuid import UUID

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    Header,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from ..core import analyzers  # noqa: F401  (imports every algorithm so they register)
from ..core import engine
from ..core.analyzers._run_diff import diff_runs
from ..core.engine import db
from ..core.engine._db_common import normalize_repo_url
from ..core.engine.registry import get_algorithm
from ..core.engine.validation import validate_project_path
from .auth import bearer_token, current_user
from .config import is_local_mode
from .folder_dialog import DialogAlreadyOpen, DialogUnavailable, choose_folder
from .ingestion import (
    build_git_source_for_branch,
    count_python_files,
    download_public_repo_archive,
    ensure_public_host,
    extract_zip_bytes,
    parse_git_source,
    resolve_local_folder,
)

router = APIRouter(prefix="/api")
db.init_db()

_API_KEY_PREFIX = "cm_"
DEFAULT_ALGORITHM = "basic_algo_3"


def _hash_api_key(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def _require_cloud_mode() -> None:
    if is_local_mode():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="API keys and GitHub Actions triggers are only available in cloud mode.",
        )


def _require_local_mode(detail: str) -> None:
    if not is_local_mode():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=detail,
        )


def _ensure_algorithm(algorithm: str) -> None:
    try:
        get_algorithm(algorithm)
    except KeyError as err:
        raise HTTPException(status_code=404, detail=f"Unknown algorithm: {algorithm}") from err


def _download_repo_archive(source: Any, extract_dir: str) -> str | None:
    """Download and extract a public repo archive, mapping errors to HTTP status codes."""
    try:
        return download_public_repo_archive(source, extract_dir)
    except TimeoutError as err:
        raise HTTPException(status_code=504, detail=str(err)) from err
    except engine.ValidationError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err


def _normalize_branch(raw: str | None) -> str | None:
    if not raw:
        return None
    cleaned = raw.strip()
    return cleaned or None


def _branch_from_ref(git_ref: str | None) -> str | None:
    if not git_ref:
        return None
    ref = git_ref.strip()
    for prefix in ("refs/heads/", "refs/tags/"):
        if ref.startswith(prefix):
            return ref[len(prefix) :] or None
    return ref or None


class ProjectRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = None
    repo_url: str | None = None
    default_branch: str | None = Field(default=None, max_length=200)


class GitProjectRequest(BaseModel):
    repo: str = Field(min_length=1, max_length=500)
    name: str | None = Field(default=None, max_length=200)
    description: str | None = None
    algorithm: str = DEFAULT_ALGORITHM


class RefreshProjectRequest(BaseModel):
    branch: str | None = Field(default=None, max_length=200)
    algorithm: str = DEFAULT_ALGORITHM
    set_default_branch: bool = False


class ApiKeyCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    project_id: int | None = None


class LocalProjectRequest(BaseModel):
    path: str = Field(min_length=1, max_length=1000)
    name: str | None = Field(default=None, max_length=200)
    description: str | None = None
    algorithm: str = DEFAULT_ALGORITHM


class AnalyzeRequest(BaseModel):
    algorithm: str
    project_id: int
    project_path: str
    commit_hash: str | None = None
    branch: str | None = None
    options: dict = Field(default_factory=dict)


async def request_user(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Local mode has no login; cloud mode validates the Supabase token."""
    if is_local_mode():
        user = {"id": "local-user"}
    else:
        token = bearer_token(authorization)
        user = await run_in_threadpool(current_user, token)
        try:
            UUID(user["id"])
        except (KeyError, ValueError, TypeError, AttributeError) as error:
            raise HTTPException(status_code=401, detail="Invalid user identity") from error

    # Set context on the request task so sync endpoints AND background tasks
    # inherit it. Changes made inside a sync endpoint's worker do not propagate.
    db.set_user_context(user["id"])
    return user


async def ci_principal(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    """Authenticate a CI request using a cloud CodeMap API key (cm_...)."""
    _require_cloud_mode()
    token = bearer_token(authorization)
    if not token.startswith(_API_KEY_PREFIX):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid API key format",
            headers={"WWW-Authenticate": "Bearer"},
        )
    key_row = await run_in_threadpool(db.lookup_api_key, _hash_api_key(token))
    if key_row is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid, revoked, or expired API key",
            headers={"WWW-Authenticate": "Bearer"},
        )
    db.set_user_context(key_row["user_id"])
    return key_row


User = Annotated[dict[str, Any], Depends(request_user)]
CiPrincipal = Annotated[dict[str, Any], Depends(ci_principal)]


@router.get("/algorithms")
def algorithms() -> dict[str, Any]:
    """List the algorithms the engine can run."""
    return {"algorithms": engine.list_algorithms()}


@router.post("/projects", status_code=201)
def create_project(body: ProjectRequest, user: User) -> dict[str, Any]:
    project_id = db.create_project(
        body.name,
        body.description,
        body.repo_url,
        default_branch=_normalize_branch(body.default_branch),
    )
    return db.get_project(project_id)


@router.get("/projects")
def list_projects(user: User) -> dict[str, Any]:
    return {"projects": db.list_projects()}


@router.get("/projects/{project_id}")
def get_project(project_id: int, user: User) -> dict[str, Any]:
    project = db.get_project(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


@router.get("/projects/{project_id}/runs")
def list_project_runs(project_id: int, user: User) -> dict[str, Any]:
    if db.get_project(project_id) is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"runs": db.list_runs(project_id)}


@router.delete("/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: int, user: User) -> Response:
    deleted = db.delete_project(project_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Project not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _run_analysis_on_existing_project(
    *,
    project_id: int,
    algorithm: str,
    project_path: str,
    commit_hash: str | None = None,
    branch: str | None = None,
    trigger_source: str = "manual",
    git_ref: str | None = None,
    event_name: str | None = None,
) -> int:
    """Validate and run an analysis on an existing project without deleting it on failure."""
    try:
        validated_path = validate_project_path(project_path)
    except engine.ValidationError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err

    try:
        run_id = engine.run_now(
            algorithm,
            project_id,
            {"project_path": validated_path},
            commit_hash=commit_hash,
            branch=branch,
            trigger_source=trigger_source,
            git_ref=git_ref,
            event_name=event_name,
        )
    except engine.ValidationError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err
    except Exception as err:
        raise HTTPException(status_code=422, detail=f"Analysis failed: {err}") from err

    if db.get_run_status(run_id) in (None, "failed"):
        raise HTTPException(status_code=422, detail="Analysis failed for the provided project.")
    return run_id


@router.post("/projects/upload", status_code=201)
async def upload_project_zip(
    file: UploadFile = File(...),
    name: Annotated[str | None, Form()] = None,
    description: Annotated[str | None, Form()] = None,
    algorithm: Annotated[str, Form()] = DEFAULT_ALGORITHM,
    user: User = None,
) -> dict[str, Any]:
    """Upload a project archive as a .zip, analyze its AST, and store ONLY the analysis.
    
    The code is extracted into a temporary directory, analyzed, and immediately deleted.
    """
    _ensure_algorithm(algorithm)

    filename = file.filename or "project.zip"
    if not (
        filename.lower().endswith(".zip")
        or file.content_type in ("application/zip", "application/x-zip-compressed")
    ):
        raise HTTPException(status_code=400, detail="Only .zip files are supported")

    proj_name = name.strip() if name and name.strip() else filename.rsplit(".", 1)[0]
    if not proj_name:
        proj_name = "unnamed-project"

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded archive is empty")

    with tempfile.TemporaryDirectory(prefix="codemap_upload_") as temp_dir:
        try:
            commit_hash = extract_zip_bytes(content, temp_dir)
        except engine.ValidationError as err:
            raise HTTPException(status_code=422, detail=str(err)) from err
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err)) from err

        return _create_and_run_project(
            name=proj_name,
            description=description,
            repo_url=None,
            algorithm=algorithm,
            project_path=temp_dir,
            commit_hash=commit_hash,
            trigger_source="manual",
        )


def _create_and_run_project(
    name: str,
    description: str | None,
    repo_url: str | None,
    algorithm: str,
    project_path: str,
    commit_hash: str | None = None,
    *,
    default_branch: str | None = None,
    branch: str | None = None,
    trigger_source: str = "manual",
    git_ref: str | None = None,
    event_name: str | None = None,
) -> dict[str, Any]:
    """Validate, create a project record, run analysis synchronously, and roll back on failure."""
    try:
        validated_path = validate_project_path(project_path)
    except engine.ValidationError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err

    project_id = db.create_project(name, description, repo_url, default_branch=default_branch)
    try:
        _run_analysis_on_existing_project(
            project_id=project_id,
            algorithm=algorithm,
            project_path=validated_path,
            commit_hash=commit_hash,
            branch=branch,
            trigger_source=trigger_source,
            git_ref=git_ref,
            event_name=event_name,
        )
    except Exception:
        db.delete_project(project_id)
        raise

    project = db.get_project(project_id)
    if project is None:
        raise HTTPException(status_code=500, detail="Failed to retrieve created project")
    return project


@router.post("/projects/git", status_code=201)
def create_project_from_git(body: GitProjectRequest, user: User) -> dict[str, Any]:
    """Download a public repository archive over HTTPS, analyze it, and clean up."""
    _ensure_algorithm(body.algorithm)

    try:
        source = parse_git_source(body.repo)
        ensure_public_host(source.hostname)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err

    proj_name = body.name.strip() if body.name and body.name.strip() else source.default_name
    with tempfile.TemporaryDirectory(prefix="codemap_repo_") as temp_dir:
        extract_dir = os.path.join(temp_dir, "repo")
        commit_hash = _download_repo_archive(source, extract_dir)

        return _create_and_run_project(
            name=proj_name,
            description=body.description,
            repo_url=source.repo_url,
            algorithm=body.algorithm,
            project_path=extract_dir,
            commit_hash=commit_hash,
            default_branch=source.branch,
            branch=source.branch,
            trigger_source="manual",
            git_ref=f"refs/heads/{source.branch}" if source.branch else None,
        )


@router.post("/projects/{project_id}/refresh")
def refresh_project(
    project_id: int,
    user: User,
    body: RefreshProjectRequest | None = None,
) -> dict[str, Any]:
    """Re-download and re-analyze a git-linked project, appending a new run to history."""
    req = body or RefreshProjectRequest()
    _ensure_algorithm(req.algorithm)

    project = db.get_project(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    repo_url = project.get("repo_url")
    if not repo_url:
        raise HTTPException(
            status_code=400,
            detail="Only repository-linked projects can be refreshed.",
        )

    target_branch = _normalize_branch(req.branch) or _normalize_branch(
        project.get("default_branch")
    )
    try:
        source = build_git_source_for_branch(repo_url, target_branch)
        ensure_public_host(source.hostname)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err

    with tempfile.TemporaryDirectory(prefix="codemap_refresh_") as temp_dir:
        extract_dir = os.path.join(temp_dir, "repo")
        commit_hash = _download_repo_archive(source, extract_dir)

        _run_analysis_on_existing_project(
            project_id=project_id,
            algorithm=req.algorithm,
            project_path=extract_dir,
            commit_hash=commit_hash,
            branch=source.branch,
            trigger_source="refresh",
            git_ref=f"refs/heads/{source.branch}" if source.branch else None,
        )

    if req.set_default_branch:
        db.update_project_default_branch(project_id, source.branch)

    updated = db.get_project(project_id)
    if updated is None:
        raise HTTPException(status_code=500, detail="Failed to retrieve refreshed project")
    return updated


@router.get("/keys")
def list_api_keys(user: User) -> dict[str, Any]:
    """List the signed-in user's cloud API keys (hashes are never returned)."""
    _require_cloud_mode()
    return {"keys": db.list_api_keys()}


@router.post("/keys", status_code=201)
def create_api_key(body: ApiKeyCreateRequest, user: User) -> dict[str, Any]:
    """Create a cloud API key for GitHub Actions; the raw key is returned once."""
    _require_cloud_mode()
    if body.project_id is not None and db.get_project(body.project_id) is None:
        raise HTTPException(status_code=404, detail="Project not found")

    raw_key = f"{_API_KEY_PREFIX}{secrets.token_urlsafe(32)}"
    key_prefix = raw_key[:11]
    key_hash = _hash_api_key(raw_key)
    record = db.create_api_key(
        name=body.name.strip(),
        key_prefix=key_prefix,
        key_hash=key_hash,
        project_id=body.project_id,
    )
    return {**record, "api_key": raw_key}


@router.delete("/keys/{api_key_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_api_key(api_key_id: int, user: User) -> Response:
    """Revoke a cloud API key so CI workflows can no longer use it."""
    _require_cloud_mode()
    if not db.revoke_api_key(api_key_id):
        raise HTTPException(status_code=404, detail="API key not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/ci/analyze", status_code=201)
async def ci_analyze(
    principal: CiPrincipal,
    file: UploadFile | None = File(default=None),
    repo: Annotated[str | None, Form()] = None,
    project_id: Annotated[int | None, Form()] = None,
    name: Annotated[str | None, Form()] = None,
    branch: Annotated[str | None, Form()] = None,
    commit_hash: Annotated[str | None, Form()] = None,
    git_ref: Annotated[str | None, Form()] = None,
    event_name: Annotated[str | None, Form()] = None,
    algorithm: Annotated[str, Form()] = DEFAULT_ALGORITHM,
) -> dict[str, Any]:
    """Trigger a project analysis from GitHub Actions using a cloud API key.

    Supports either an uploaded .zip archive (public and private repos) or a
    public repo URL / owner/repo shorthand to pull over HTTPS.
    """
    _ensure_algorithm(algorithm)

    scoped_project_id = principal.get("project_id")
    parsed_source = None
    if repo and repo.strip():
        try:
            parsed_source = parse_git_source(repo.strip())
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err)) from err

    target_project = None
    created_new = False

    if project_id is not None:
        if scoped_project_id is not None and scoped_project_id != project_id:
            raise HTTPException(status_code=403, detail="API key is not scoped to this project")
        target_project = db.get_project(project_id)
        if target_project is None:
            raise HTTPException(status_code=404, detail="Project not found")
        existing_repo = target_project.get("repo_url")
        if (
            parsed_source is not None
            and existing_repo
            and normalize_repo_url(existing_repo) != normalize_repo_url(parsed_source.repo_url)
        ):
            raise HTTPException(
                status_code=403 if scoped_project_id is not None else 409,
                detail="Repository does not match the target project's linked repository.",
            )
    elif parsed_source is not None:
        existing = db.find_project_by_repo_url(parsed_source.repo_url)
        if existing is not None:
            if scoped_project_id is not None and scoped_project_id != existing["project_id"]:
                raise HTTPException(status_code=403, detail="API key is not scoped to this project")
            target_project = existing
        elif scoped_project_id is not None:
            target_project = db.get_project(scoped_project_id)
            if target_project is None:
                raise HTTPException(status_code=404, detail="Project not found")
            existing_repo = target_project.get("repo_url")
            if (
                existing_repo
                and normalize_repo_url(existing_repo) != normalize_repo_url(parsed_source.repo_url)
            ):
                raise HTTPException(status_code=403, detail="API key is not scoped to this repository")
        else:
            created_new = True
    elif scoped_project_id is not None:
        target_project = db.get_project(scoped_project_id)
        if target_project is None:
            raise HTTPException(status_code=404, detail="Project not found")
    else:
        raise HTTPException(
            status_code=400,
            detail="Provide project_id or repo to identify the target project.",
        )

    clean_ref = _normalize_branch(git_ref)
    clean_branch = _normalize_branch(branch) or _branch_from_ref(clean_ref)
    clean_event = _normalize_branch(event_name)
    clean_commit = _normalize_branch(commit_hash)
    if clean_commit:
        clean_commit = clean_commit[:40]

    def _run_ci_in_dir(extract_dir: str, detected_sha: str | None) -> tuple[int, int]:
        nonlocal target_project
        final_sha = clean_commit or detected_sha
        if created_new:
            assert parsed_source is not None
            proj_name = name.strip() if name and name.strip() else parsed_source.default_name
            final_branch = clean_branch or parsed_source.branch
            proj = _create_and_run_project(
                name=proj_name,
                description=None,
                repo_url=parsed_source.repo_url,
                algorithm=algorithm,
                project_path=extract_dir,
                commit_hash=final_sha,
                default_branch=final_branch,
                branch=final_branch,
                trigger_source="github_actions",
                git_ref=clean_ref,
                event_name=clean_event,
            )
            target_project = proj
            return proj["project_id"], proj["latest_run"]["run_id"]

        assert target_project is not None
        run_id = _run_analysis_on_existing_project(
            project_id=target_project["project_id"],
            algorithm=algorithm,
            project_path=extract_dir,
            commit_hash=final_sha,
            branch=clean_branch or target_project.get("default_branch"),
            trigger_source="github_actions",
            git_ref=clean_ref,
            event_name=clean_event,
        )
        return target_project["project_id"], run_id

    if file is not None:
        content = await file.read()
        with tempfile.TemporaryDirectory(prefix="codemap_ci_") as temp_dir:
            try:
                detected_sha = extract_zip_bytes(content, temp_dir)
            except engine.ValidationError as err:
                raise HTTPException(status_code=422, detail=str(err)) from err
            except ValueError as err:
                raise HTTPException(status_code=400, detail=str(err)) from err
            target_id, run_id = await run_in_threadpool(_run_ci_in_dir, temp_dir, detected_sha)
    else:
        repo_url = (
            parsed_source.repo_url
            if parsed_source is not None
            else (target_project.get("repo_url") if target_project else None)
        )
        if not repo_url:
            raise HTTPException(
                status_code=400,
                detail="Upload a .zip file or link a public repository URL to run CI analysis.",
            )
        target_branch = (
            clean_branch
            or (parsed_source.branch if parsed_source else None)
            or (target_project.get("default_branch") if target_project else None)
        )
        try:
            source = build_git_source_for_branch(repo_url, target_branch)
            ensure_public_host(source.hostname)
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err)) from err

        with tempfile.TemporaryDirectory(prefix="codemap_ci_repo_") as temp_dir:
            extract_dir = os.path.join(temp_dir, "repo")
            detected_sha = await run_in_threadpool(_download_repo_archive, source, extract_dir)
            target_id, run_id = await run_in_threadpool(_run_ci_in_dir, extract_dir, detected_sha)

    updated = db.get_project(target_id)
    return {
        "project_id": target_id,
        "run_id": run_id,
        "status": "done",
        "project": updated,
    }


@router.post("/local/choose-folder")
def choose_local_folder(user: User) -> dict[str, Any]:
    """Open the system's folder window; `path` is null when the user cancels (local mode only)."""
    _require_local_mode("Choosing a folder on this machine is only available in local mode.")
    try:
        path = choose_folder()
    except DialogAlreadyOpen as err:
        raise HTTPException(status_code=409, detail="A folder window is already open.") from err
    except DialogUnavailable as err:
        raise HTTPException(
            status_code=501, detail="Could not open a folder window. Type the folder path instead."
        ) from err
    if path is None:
        return {"path": None, "python_files": 0}
    path = os.path.normpath(path)
    return {"path": path, "python_files": count_python_files(path)}


@router.post("/projects/local", status_code=201)
def create_project_from_local(body: LocalProjectRequest, user: User) -> dict[str, Any]:
    """Analyze a local directory directly (local mode only)."""
    _require_local_mode(
        "Local folder paths are only available in local mode. "
        "Upload a folder or ZIP archive instead."
    )
    _ensure_algorithm(body.algorithm)

    try:
        full_path, default_name = resolve_local_folder(body.path)
    except engine.ValidationError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err

    proj_name = body.name.strip() if body.name and body.name.strip() else default_name

    return _create_and_run_project(
        name=proj_name,
        description=body.description,
        repo_url=None,
        algorithm=body.algorithm,
        project_path=full_path,
    )


@router.post("/projects/seed-demo", status_code=201)
def seed_demo_project(user: User) -> dict[str, Any]:
    """Analyzes a built-in sample project and persists its analysis for instant exploration."""
    demo_path = os.path.join(
        os.path.dirname(__file__), "..", "..", "Main_Algo_draft", "tests", "fixtures", "seeded_project"
    )
    if not os.path.isdir(demo_path):
        raise HTTPException(
            status_code=500,
            detail="Built-in sample project directory was not found.",
        )

    proj_id = db.create_project(
        name="shop-billing-system",
        description="Demo eCommerce architecture with payment cycles, caching, and recursion",
        repo_url=None,
    )
    engine.run_now(DEFAULT_ALGORITHM, proj_id, {"project_path": os.path.abspath(demo_path)})
    project = db.get_project(proj_id)
    if project is None:
        raise HTTPException(status_code=500, detail="Failed to retrieve seeded project")
    return project


@router.post("/analyze", status_code=202)
def analyze(
    body: AnalyzeRequest, background_tasks: BackgroundTasks, user: User
) -> dict[str, Any]:
    """Validate the request, queue a run, and process it in the background (local mode only)."""
    _require_local_mode(
        "Server-side path analysis is only available in local mode. "
        "Use ZIP upload or Git import instead."
    )
    raw_input = {"project_path": body.project_path, "options": body.options}
    try:
        run_id, data = engine.submit(
            body.algorithm,
            body.project_id,
            raw_input,
            body.commit_hash,
            branch=_normalize_branch(body.branch),
        )
    except KeyError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except engine.ValidationError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error

    background_tasks.add_task(engine.execute, run_id, body.algorithm, data)
    return {"run_id": run_id, "status": "queued"}


@router.get("/runs/{run_id}")
def get_run(run_id: int, user: User) -> dict[str, Any]:
    """Return the status and results of one run."""
    run = db.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")
    return run


@router.get("/runs/{run_id}/diff")
def get_run_diff(run_id: int, user: User, against: int | None = None) -> dict[str, Any]:
    """What changed since an earlier run (default: the previous completed run, same branch first)."""
    run = db.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")
    if against is None:
        earlier = [
            r
            for r in db.list_runs(run["project_id"])  # newest first
            if r["status"] == "done" and r["run_id"] < run_id
        ]
        same_branch = [r for r in earlier if r.get("branch") == run.get("branch")]
        candidates = same_branch or earlier
        if not candidates:
            return {"against": None, "diff": None}
        against = candidates[0]["run_id"]
    base = db.get_run(against)
    if base is None or base["project_id"] != run["project_id"]:
        raise HTTPException(status_code=404, detail="Run to compare with not found")
    return {"against": against, "diff": diff_runs(base, run)}
