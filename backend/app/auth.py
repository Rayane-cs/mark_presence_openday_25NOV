from collections.abc import Mapping
from datetime import timedelta
from functools import wraps
import hashlib
import hmac
from typing import Any
from urllib.parse import urlsplit

import bcrypt
from flask import Response, current_app, g, request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import LoginAttempt
from app.security import json_error
from app.time_utils import as_utc_datetime, utc_now

SESSION_COOKIE_NAME = "infobrains_admin_session"
SESSION_SALT = "admin-session"
RATE_LIMIT_MAX_FAILURES = 5
RATE_LIMIT_WINDOW_MINUTES = 15
FAILURE_DELAY_SECONDS = 0.25


def _password_fingerprint(secret_key: str, password_hash: str) -> str:
    return hmac.new(
        secret_key.encode("utf-8"),
        password_hash.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()[:32]


def verify_admin_password(password: str, stored_hash: str) -> bool:
    if not password or not stored_hash:
        return False
    pw_bytes = password.encode("utf-8")
    if len(pw_bytes) > 72:
        return False
    try:
        return bcrypt.checkpw(pw_bytes, stored_hash.encode("utf-8"))
    except ValueError:
        return False


def create_session_token(config: Mapping[str, Any]) -> str:
    secret_key = str(config.get("SECRET_KEY") or "")
    pw_hash = str(config.get("ADMIN_PASSWORD_HASH") or "")
    if not secret_key or not pw_hash:
        raise RuntimeError("SECRET_KEY and ADMIN_PASSWORD_HASH must be configured.")

    serializer = URLSafeTimedSerializer(secret_key, salt=SESSION_SALT)
    return serializer.dumps(
        {
            "role": "admin",
            "pw_fp": _password_fingerprint(secret_key, pw_hash),
        }
    )


def verify_session_token(token: str, config: Mapping[str, Any]) -> dict[str, Any] | None:
    secret_key = str(config.get("SECRET_KEY") or "")
    pw_hash = str(config.get("ADMIN_PASSWORD_HASH") or "")
    if not token or not secret_key or not pw_hash:
        return None

    max_age = (
        int(config["SESSION_MAX_AGE_SECONDS"])
        if "SESSION_MAX_AGE_SECONDS" in config
        else max(1, int(config.get("SESSION_HOURS") or 8)) * 3600
    )
    serializer = URLSafeTimedSerializer(secret_key, salt=SESSION_SALT)
    try:
        data = serializer.loads(token, max_age=max_age)
    except (BadSignature, SignatureExpired):
        return None

    if not isinstance(data, dict) or data.get("role") != "admin":
        return None

    expected_fp = _password_fingerprint(secret_key, pw_hash)
    if not hmac.compare_digest(str(data.get("pw_fp") or ""), expected_fp):
        return None

    return data


def _cookie_secure(config: Mapping[str, Any]) -> bool:
    is_prod = str(config.get("FLASK_ENV", "production")).lower() == "production"
    return is_prod or request.is_secure


def set_session_cookie(response: Response, token: str, config: Mapping[str, Any]) -> None:
    max_age = max(1, int(config.get("SESSION_HOURS") or 8)) * 3600
    response.set_cookie(
        SESSION_COOKIE_NAME,
        token,
        max_age=max_age,
        httponly=True,
        secure=_cookie_secure(config),
        samesite="Strict",
        path="/",
    )


def clear_session_cookie(response: Response, config: Mapping[str, Any]) -> None:
    response.delete_cookie(
        SESSION_COOKIE_NAME,
        path="/",
        samesite="Strict",
        httponly=True,
        secure=_cookie_secure(config),
    )


def get_client_ip() -> str:
    real_ip = request.headers.get("X-Real-IP")
    if real_ip and real_ip.strip():
        return real_ip.strip()
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        first = forwarded_for.split(",")[0].strip()
        if first:
            return first
    return (request.remote_addr or "unknown").strip()


def hash_ip(raw_ip: str, secret_key: str) -> str:
    key = (secret_key or "infobrains-ip-salt").encode("utf-8")
    return hmac.new(key, raw_ip.encode("utf-8"), hashlib.sha256).hexdigest()


def check_rate_limit(db: Session, ip_hash: str) -> int | None:
    cutoff = utc_now() - timedelta(minutes=RATE_LIMIT_WINDOW_MINUTES)
    last_success_id = db.scalar(
        select(func.max(LoginAttempt.id)).where(
            LoginAttempt.ip_hash == ip_hash,
            LoginAttempt.success.is_(True),
            LoginAttempt.attempted_at >= cutoff,
        )
    )
    recent_failures = db.scalars(
        select(LoginAttempt.attempted_at)
        .where(
            LoginAttempt.ip_hash == ip_hash,
            LoginAttempt.success.is_(False),
            LoginAttempt.attempted_at >= cutoff,
            LoginAttempt.id > (last_success_id or 0),
        )
        .order_by(LoginAttempt.attempted_at.asc())
    ).all()

    if len(recent_failures) < RATE_LIMIT_MAX_FAILURES:
        return None

    oldest_relevant = as_utc_datetime(recent_failures[-RATE_LIMIT_MAX_FAILURES])
    expires_at = oldest_relevant + timedelta(minutes=RATE_LIMIT_WINDOW_MINUTES)
    return max(1, int((expires_at - utc_now()).total_seconds()) + 1)


def record_login_attempt(db: Session, ip_hash: str, success: bool) -> None:
    db.add(LoginAttempt(ip_hash=ip_hash, success=success))
    db.commit()


def _extract_request_origin() -> str:
    origin = request.headers.get("Origin")
    if origin:
        return origin.strip().rstrip("/")
    referer = request.headers.get("Referer")
    if referer:
        parts = urlsplit(referer.strip())
        if parts.scheme and parts.netloc:
            return f"{parts.scheme}://{parts.netloc}"
    return ""


def verify_csrf() -> tuple[bool, str]:
    if not request.headers.get("X-Requested-With", "").strip():
        return False, "Missing required X-Requested-With header."

    req_origin = _extract_request_origin()
    allowed_origins = current_app.config.get("FRONTEND_ORIGINS") or []

    if allowed_origins:
        if req_origin not in allowed_origins:
            return False, "Request origin is not allowed."
    elif req_origin and req_origin != request.host_url.rstrip("/"):
        return False, "Request origin does not match host."

    return True, ""


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if request.method not in ("GET", "HEAD", "OPTIONS"):
            ok, reason = verify_csrf()
            if not ok:
                return json_error(403, "csrf_failed", reason)

        token = request.cookies.get(SESSION_COOKIE_NAME, "")
        session_data = verify_session_token(token, current_app.config)
        if session_data is None:
            return json_error(401, "unauthorized", "Authentication required.")

        g.admin_session = session_data
        return fn(*args, **kwargs)

    return wrapper
