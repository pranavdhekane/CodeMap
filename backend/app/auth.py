"""Small Supabase Auth HTTP client and FastAPI authentication helpers."""

from typing import Annotated, Any

from fastapi import Depends, Header, HTTPException, status
from pydantic import BaseModel, EmailStr, Field

from ..core.engine._http import shared_http_client
from .config import required_setting


class Credentials(BaseModel):
    """Email and password submitted by the login form."""

    email: EmailStr
    password: str = Field(min_length=6)


class SignUpCredentials(Credentials):
    """Account registration fields."""

    full_name: str = Field(min_length=1, max_length=100)


class RefreshToken(BaseModel):
    """Refresh token submitted when an access token expires."""

    refresh_token: str = Field(min_length=1)


def supabase_request(
    path: str,
    *,
    method: str = "GET",
    payload: dict[str, Any] | None = None,
    access_token: str | None = None,
) -> dict[str, Any]:
    """Call a Supabase Auth endpoint and return its JSON response."""
    base_url = required_setting("SUPABASE_URL").rstrip("/")
    api_key = required_setting("SUPABASE_PUBLISHABLE_KEY")
    import httpx  # here, not at the top: local mode never needs it

    headers = {"apikey": api_key}
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"

    try:
        response = shared_http_client().request(
            method, f"{base_url}/auth/v1/{path}", json=payload, headers=headers, timeout=10
        )
    except httpx.RequestError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Authentication service is unavailable: {error}",
        ) from error

    if response.is_error:
        try:
            detail = response.json().get("msg", "Authentication request failed")
        except (ValueError, AttributeError):
            detail = "Authentication request failed"
        raise HTTPException(status_code=response.status_code, detail=detail)
    return response.json() if response.content else {}


def bearer_token(authorization: Annotated[str | None, Header()] = None) -> str:
    """Extract a JWT from an Authorization Bearer header."""
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return token


def current_user(
    token: Annotated[str, Depends(bearer_token)],
) -> dict[str, Any]:
    """Validate a JWT with Supabase and return its current user."""
    return supabase_request("user", access_token=token)
