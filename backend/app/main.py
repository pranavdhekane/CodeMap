"""CodeMap FastAPI application."""

from pathlib import Path
import sys
from typing import Annotated, Any

from fastapi import Depends, FastAPI, HTTPException, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .auth import (
    Credentials,
    RefreshToken,
    SignUpCredentials,
    bearer_token,
    current_user,
    supabase_request,
)
from .analysis import router as analysis_router
from .config import allowed_origins, is_local_mode

app = FastAPI(
    title="CodeMap API",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(analysis_router)


@app.get("/api/health")
def health() -> dict[str, Any]:
    """Report that the API process is running."""
    return {"status": "ok", "local_mode": is_local_mode()}


@app.get("/api/config")
def get_config() -> dict[str, Any]:
    """Return runtime configuration flags."""
    return {"run_local": is_local_mode()}


@app.post("/api/auth/signup")
def signup(credentials: SignUpCredentials) -> dict[str, Any]:
    """Create a Supabase user and return a session when confirmation is disabled."""
    if is_local_mode():
        return {
            "access_token": "local-token",
            "refresh_token": "local-refresh-token",
            "expires_in": 3600,
            "user": {
                "id": "local-user",
                "email": "local@offline.machine",
                "user_metadata": {"full_name": credentials.full_name or "Local User"},
            },
        }
    return supabase_request(
        "signup",
        method="POST",
        payload={
            "email": credentials.email,
            "password": credentials.password,
            "data": {"full_name": credentials.full_name},
        },
    )


@app.post("/api/auth/login")
def login(credentials: Credentials) -> dict[str, Any]:
    """Exchange email and password for a Supabase JWT session."""
    if is_local_mode():
        return {
            "access_token": "local-token",
            "refresh_token": "local-refresh-token",
            "expires_in": 3600,
            "user": {
                "id": "local-user",
                "email": "local@offline.machine",
                "user_metadata": {"full_name": "Local User"},
            },
        }
    return supabase_request(
        "token?grant_type=password",
        method="POST",
        payload=credentials.model_dump(mode="json"),
    )


@app.post("/api/auth/refresh")
def refresh(token: RefreshToken) -> dict[str, Any]:
    """Exchange a refresh token for a fresh JWT session."""
    if is_local_mode():
        return {
            "access_token": "local-token",
            "refresh_token": "local-refresh-token",
            "expires_in": 3600,
            "user": {
                "id": "local-user",
                "email": "local@offline.machine",
                "user_metadata": {"full_name": "Local User"},
            },
        }
    return supabase_request(
        "token?grant_type=refresh_token",
        method="POST",
        payload=token.model_dump(),
    )


@app.post("/api/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(token: Annotated[str, Depends(bearer_token)]) -> Response:
    """Revoke the active Supabase session."""
    if not is_local_mode():
        supabase_request("logout", method="POST", access_token=token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/api/auth/me")
def me(user: Annotated[dict[str, Any], Depends(current_user)]) -> dict[str, Any]:
    """Return the authenticated user."""
    return user


def _frontend_dist_dir() -> Path | None:
    """Return the built frontend directory if bundled or built locally."""
    if getattr(sys, "frozen", False):
        base = Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
        candidate = base / "web_dist"
    else:
        candidate = Path(__file__).resolve().parents[2] / "frontend" / "apps" / "web" / "dist"
    return candidate if (candidate / "index.html").is_file() else None


_dist_dir = _frontend_dist_dir()
if _dist_dir is not None:
    _dist_root = _dist_dir.resolve()

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_frontend(full_path: str) -> FileResponse:
        """Serve built frontend assets and SPA fallback for non-API routes."""
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not Found")
        target = (_dist_root / full_path).resolve()
        if full_path and target.is_relative_to(_dist_root) and target.is_file():
            return FileResponse(target)
        return FileResponse(_dist_root / "index.html")
