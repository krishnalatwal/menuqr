"""Server-side verification of Supabase Auth JWTs.

Restaurant owners sign in through Supabase Auth (email + password) on the
frontend. The frontend sends the Supabase access token as a Bearer token;
this module verifies it against Supabase's JWKS endpoint (via PyJWKClient)
before any owner route trusts the caller.

The backend never uses the Supabase service-role / secret key. Verification
needs only the public JWKS document.

Configuration (environment only, never hardcoded):
    SUPABASE_URL=https://<project-ref>.supabase.co

The JWKS document is fetched once and cached for 10 minutes. If
SUPABASE_URL is not set, owner routes answer 503 — auth cannot be verified
without it, and failing open is not an option.
"""
import os
import uuid

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")

_jwks_client = None


def _get_jwks_client() -> PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        _jwks_client = PyJWKClient(
            f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json",
            cache_jwk_set=True,
            lifespan=600,
        )
    return _jwks_client


def verify_supabase_token(token: str) -> dict:
    """Verify a Supabase access token, return its claims (``sub`` is the user id)."""
    if not SUPABASE_URL:
        raise HTTPException(
            status_code=503,
            detail="SUPABASE_URL is not configured on the server",
        )
    try:
        signing_key = _get_jwks_client().get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            # Supabase signs newer projects with ES256 and older ones with
            # RS256 — accept both, or logins on ES256 projects fail with
            # "Invalid token" even though the token is genuine.
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            issuer=f"{SUPABASE_URL}/auth/v1",
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired — please sign in again")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    return claims


def get_current_user_id(
    credentials: HTTPAuthorizationCredentials = Depends(HTTPBearer(auto_error=False)),
) -> str:
    """FastAPI dependency: the Supabase user id of the caller, or 401."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Missing bearer token")
    claims = verify_supabase_token(credentials.credentials)
    user_id = claims.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Token has no user id")
    return user_id


def parse_owner_id(user_id: str) -> uuid.UUID:
    """Convert a JWT ``sub`` to a UUID for database comparisons, or 401."""
    try:
        return uuid.UUID(user_id)
    except (ValueError, AttributeError, TypeError):
        raise HTTPException(status_code=401, detail="Token has an invalid user id")
