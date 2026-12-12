"""Kitchen-staff sessions for MenuQR.

Staff are NOT Supabase users — they are created by the owner with a short
numeric PIN and log in on the kitchen board with the outlet slug + their
name + PIN. A successful login returns a short-lived signed token (12h)
that only opens the staff board endpoints: list active orders and advance
an order placed → preparing → ready. Staff can never touch the owner
routes, the menu, payments or settings.

The signing secret comes from ``STAFF_SESSION_SECRET`` when set; otherwise
a random key is generated at process start, so tokens die when the backend
restarts (staff just log in again with the PIN). No service-role key, no
paid service, nothing stored outside the staff table.
"""
import base64
import hashlib
import hmac
import json
import os
import time
import uuid

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

import models
from database import get_db

_TOKEN_TTL_SECONDS = 12 * 60 * 60  # 12 hours — one kitchen shift, then re-login.

_env_secret = os.environ.get("STAFF_SESSION_SECRET", "")
_SECRET = _env_secret.encode() if _env_secret else os.urandom(32)


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def hash_pin(pin: str, salt: bytes | None = None) -> tuple[str, str]:
    """PBKDF2 hash of a staff PIN. Returns (salt_hex, hash_hex)."""
    if salt is None:
        salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode(), salt, 100_000)
    return salt.hex(), digest.hex()


def verify_pin(pin: str, salt_hex: str, hash_hex: str) -> bool:
    """Constant-time PIN check against a stored salt + hash."""
    try:
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
    except ValueError:
        return False
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode(), salt, 100_000)
    return hmac.compare_digest(digest, expected)


def issue_staff_token(staff: models.Staff) -> str:
    """Signed token for one staff member: base64(payload).base64(hmac)."""
    payload = {
        "sid": str(staff.id),
        "rid": str(staff.restaurant_id),
        "exp": int(time.time()) + _TOKEN_TTL_SECONDS,
    }
    body = _b64(json.dumps(payload, separators=(",", ":")).encode())
    sig = _b64(hmac.new(_SECRET, body.encode(), hashlib.sha256).digest())
    return f"{body}.{sig}"


def _decode_staff_token(token: str) -> dict:
    try:
        body, sig = token.split(".", 1)
        expected = _b64(hmac.new(_SECRET, body.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expected):
            raise ValueError("bad signature")
        payload = json.loads(_unb64(body))
        if not isinstance(payload, dict) or int(payload["exp"]) < time.time():
            raise ValueError("expired")
        return payload
    except (ValueError, KeyError, TypeError, AttributeError):
        raise HTTPException(status_code=401, detail="Invalid or expired staff session")


def get_current_staff(
    credentials: HTTPAuthorizationCredentials = Depends(HTTPBearer(auto_error=False)),
    db: Session = Depends(get_db),
) -> models.Staff:
    """FastAPI dependency: the staff member behind a staff token, or 401."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Missing staff session")
    payload = _decode_staff_token(credentials.credentials)
    try:
        staff_id = uuid.UUID(payload["sid"])
    except (ValueError, AttributeError, TypeError):
        raise HTTPException(status_code=401, detail="Invalid staff session")
    staff = db.query(models.Staff).filter(models.Staff.id == staff_id).first()
    if staff is None:
        raise HTTPException(status_code=401, detail="Staff member no longer exists")
    return staff
