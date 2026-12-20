"""API endpoints for projects and for running algorithms through the engine."""

import io
import os
import tempfile
import zipfile
from pathlib import Path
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
from ..core.engine import db
from ..core.engine.registry import get_algorithm
from ..core.engine.validation import validate_project_path
from .auth import bearer_token, current_user
from .config import is_local_mode
from .ingestion import (
    check_directory_size,
    clone_public_repo,
    ensure_public_host,
    parse_git_source,
    read_git_commit_hash,
    remove_tree_force,
    resolve_local_folder,
)

router = APIRouter(prefix="/api")
db.init_db()


class ProjectRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = None
    repo_url: str | None = None


class GitProjectRequest(BaseModel):
    repo: str = Field(min_length=1, max_length=500)
    name: str | None = Field(default=None, max_length=200)
    description: str | None = None
    algorithm: str = "basic_algo_1"


class LocalProjectRequest(BaseModel):
    path: str = Field(min_length=1, max_length=1000)
    name: str | None = Field(default=None, max_length=200)
    description: str | None = None
    algorithm: str = "basic_algo_1"


class AnalyzeRequest(BaseModel):
    algorithm: str
    project_id: int
    project_path: str
    commit_hash: str | None = None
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


User = Annotated[dict[str, Any], Depends(request_user)]


@router.get("/algorithms")
def algorithms() -> dict[str, Any]:
    """List the algorithms the engine can run."""
    return {"algorithms": engine.list_algorithms()}


@router.post("/projects", status_code=201)
def create_project(body: ProjectRequest, user: User) -> dict[str, Any]:
    project_id = db.create_project(body.name, body.description, body.repo_url)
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


@router.delete("/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: int, user: User) -> Response:
    deleted = db.delete_project(project_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Project not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/projects/upload", status_code=201)
async def upload_project_zip(
    file: UploadFile = File(...),
    name: Annotated[str | None, Form()] = None,
    description: Annotated[str | None, Form()] = None,
    algorithm: Annotated[str, Form()] = "basic_algo_1",
    user: User = None,
) -> dict[str, Any]:
    """Upload a project archive as a .zip, analyze its AST, and store ONLY the analysis.
    
    The code is extracted into a temporary directory, analyzed, and immediately deleted.
    """
    filename = file.filename or "project.zip"
    if not (
        filename.lower().endswith(".zip")
        or file.content_type in ("application/zip", "application/x-zip-compressed", "multipart/form-data")
    ):
        raise HTTPException(status_code=400, detail="Only .zip files are supported")

    proj_name = name.strip() if name and name.strip() else Path(filename).stem
    if not proj_name:
        proj_name = "unnamed-project"

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded archive is empty")

    # 1. Create the project record
    project_id = db.create_project(proj_name, description, None)

    # 2. Extract into a temporary directory, run analysis, and delete temporary folder
    with tempfile.TemporaryDirectory() as temp_dir:
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as zf:
                target_base = os.path.abspath(temp_dir)
                for member in zf.namelist():
                    dest = os.path.abspath(os.path.join(temp_dir, member))
                    if not (dest == target_base or dest.startswith(target_base + os.sep)):
                        raise HTTPException(
                            status_code=400,
                            detail="Zip archive contains unsafe relative paths",
                        )
                zf.extractall(temp_dir)
        except zipfile.BadZipFile as err:
            raise HTTPException(status_code=400, detail="Invalid zip file archive") from err

        # If archive unzips to a single root directory (e.g. repo-main/), point analysis to that
        entries = [
            os.path.join(temp_dir, e)
            for e in os.listdir(temp_dir)
            if not e.startswith("__MACOSX") and not e.startswith(".")
        ]
        target_path = temp_dir
        if len(entries) == 1 and os.path.isdir(entries[0]):
            target_path = entries[0]

        # Run analysis synchronously while temp_dir is alive
        try:
            engine.run_now(algorithm, project_id, {"project_path": target_path})
        except Exception as err:
            # Clean up the project on unrecoverable failure
            db.delete_project(project_id)
            raise HTTPException(status_code=422, detail=f"Analysis failed: {err}") from err

    # The temp_dir is deleted; return project with persisted analysis summary
    project = db.get_project(project_id)
    if project is None:
        raise HTTPException(status_code=500, detail="Failed to retrieve created project")
    return project


def _create_and_run_project(
    name: str,
    description: str | None,
    repo_url: str | None,
    algorithm: str,
    project_path: str,
    commit_hash: str | None = None,
) -> dict[str, Any]:
    """Validate, create a project record, run analysis synchronously, and roll back on failure."""
    try:
        get_algorithm(algorithm)
    except KeyError as err:
        raise HTTPException(status_code=404, detail=f"Unknown algorithm: {algorithm}") from err

    try:
        validated_path = validate_project_path(project_path)
    except engine.ValidationError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err

    project_id = db.create_project(name, description, repo_url)
    try:
        run_id = engine.run_now(
            algorithm, project_id, {"project_path": validated_path}, commit_hash=commit_hash
        )
    except engine.ValidationError as err:
        db.delete_project(project_id)
        raise HTTPException(status_code=422, detail=str(err)) from err
    except Exception as err:
        db.delete_project(project_id)
        raise HTTPException(status_code=422, detail=f"Analysis failed: {err}") from err

    run = db.get_run(run_id)
    if run is None or run.get("status") == "failed":
        db.delete_project(project_id)
        raise HTTPException(status_code=422, detail="Analysis failed for the provided project.")

    project = db.get_project(project_id)
    if project is None:
        raise HTTPException(status_code=500, detail="Failed to retrieve created project")
    return project


@router.post("/projects/git", status_code=201)
def create_project_from_git(body: GitProjectRequest, user: User) -> dict[str, Any]:
    """Shallow-clone a public git repository, analyze it, and delete the temporary checkout."""
    try:
        get_algorithm(body.algorithm)
    except KeyError as err:
        raise HTTPException(status_code=404, detail=f"Unknown algorithm: {body.algorithm}") from err

    try:
        source = parse_git_source(body.repo)
        ensure_public_host(source.hostname)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err

    proj_name = body.name.strip() if body.name and body.name.strip() else source.default_name
    temp_dir = tempfile.mkdtemp(prefix="codemap_git_")
    clone_dir = os.path.join(temp_dir, "repo")
    try:
        try:
            commit_hash = clone_public_repo(source, clone_dir)
        except TimeoutError as err:
            raise HTTPException(status_code=504, detail=str(err)) from err
        except RuntimeError as err:
            raise HTTPException(status_code=503, detail=str(err)) from err
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err)) from err

        try:
            check_directory_size(clone_dir)
        except engine.ValidationError as err:
            raise HTTPException(status_code=422, detail=str(err)) from err

        return _create_and_run_project(
            name=proj_name,
            description=body.description,
            repo_url=source.repo_url,
            algorithm=body.algorithm,
            project_path=clone_dir,
            commit_hash=commit_hash,
        )
    finally:
        remove_tree_force(temp_dir)


@router.post("/projects/local", status_code=201)
def create_project_from_local(body: LocalProjectRequest, user: User) -> dict[str, Any]:
    """Analyze a local directory directly (local mode only)."""
    if not is_local_mode():
        raise HTTPException(
            status_code=403,
            detail=(
                "Local folder paths are only available in local mode. "
                "Upload a folder or ZIP archive instead."
            ),
        )

    try:
        full_path, default_name = resolve_local_folder(body.path)
    except engine.ValidationError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err

    proj_name = body.name.strip() if body.name and body.name.strip() else default_name
    commit_hash = read_git_commit_hash(full_path)

    return _create_and_run_project(
        name=proj_name,
        description=body.description,
        repo_url=None,
        algorithm=body.algorithm,
        project_path=full_path,
        commit_hash=commit_hash,
    )


@router.post("/projects/seed-demo", status_code=201)
def seed_demo_project(user: User) -> dict[str, Any]:
    """Analyzes a built-in sample project and persists its analysis for instant exploration."""
    demo_path = os.path.join(
        os.path.dirname(__file__), "..", "..", "Main_Algo_draft", "tests", "fixtures", "seeded_project"
    )
    if not os.path.isdir(demo_path):
        demo_path = os.path.join(os.path.dirname(__file__), "..", "..", "backend")

    proj_id = db.create_project(
        name="shop-billing-system",
        description="Demo eCommerce architecture with payment cycles, caching, and recursion",
        repo_url=None,
    )
    engine.run_now("basic_algo_1", proj_id, {"project_path": os.path.abspath(demo_path)})
    project = db.get_project(proj_id)
    if project is None:
        raise HTTPException(status_code=500, detail="Failed to retrieve seeded project")
    return project


@router.post("/analyze", status_code=202)
def analyze(
    body: AnalyzeRequest, background_tasks: BackgroundTasks, user: User
) -> dict[str, Any]:
    """Validate the request, queue a run, and process it in the background."""
    raw_input = {"project_path": body.project_path, "options": body.options}
    try:
        run_id, data = engine.submit(
            body.algorithm, body.project_id, raw_input, body.commit_hash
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
