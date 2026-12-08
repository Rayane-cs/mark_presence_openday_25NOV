from collections.abc import Mapping
from datetime import timedelta
from functools import wraps
import hashlib
import hmac
import secrets
from typing import Any
from urllib.parse import urlsplit
import uuid

import bcrypt
from flask import Response, current_app, g, request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import AdminSession, LoginAttempt
from app.security import json_error
from app.time_utils import as_utc_datetime, utc_now

SESSION_COOKIE_NAME = "infobrains_admin_session"
CSRF_COOKIE_NAME = "infobrains_admin_csrf"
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


def _session_max_age(config: Mapping[str, Any]) -> int:
    if "SESSION_MAX_AGE_SECONDS" in config:
        return int(config["SESSION_MAX_AGE_SECONDS"])
    return max(1, int(config.get("SESSION_HOURS") or 8)) * 3600


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_admin_session(
    db: Session,
    config: Mapping[str, Any],
    ip_hash: str,
) -> tuple[AdminSession, str, str]:
    secret_key = str(config.get("SECRET_KEY") or "")
    pw_hash = str(config.get("ADMIN_PASSWORD_HASH") or "")
    if not secret_key or not pw_hash:
        raise RuntimeError("SECRET_KEY and ADMIN_PASSWORD_HASH must be configured.")

    session_id = uuid.uuid4()
    csrf_token = secrets.token_urlsafe(32)
    serializer = URLSafeTimedSerializer(secret_key, salt=SESSION_SALT)
    token = serializer.dumps(
        {
            "role": "admin",
            "sid": str(session_id),
            "pw_fp": _password_fingerprint(secret_key, pw_hash),
            "nonce": secrets.token_urlsafe(32),
        }
    )
    max_age = max(1, _session_max_age(config))
    admin_session = AdminSession(
        id=session_id,
        token_hash=_token_hash(token),
        csrf_hash=_token_hash(csrf_token),
        ip_hash=ip_hash,
        expires_at=utc_now() + timedelta(seconds=max_age),
    )
    db.add(admin_session)
    return admin_session, token, csrf_token


def load_admin_session(token: str, config: Mapping[str, Any], db: Session) -> AdminSession | None:
    secret_key = str(config.get("SECRET_KEY") or "")
    pw_hash = str(config.get("ADMIN_PASSWORD_HASH") or "")
    if not token or not secret_key or not pw_hash:
        return None

    serializer = URLSafeTimedSerializer(secret_key, salt=SESSION_SALT)
    try:
        data = serializer.loads(token, max_age=_session_max_age(config))
    except (BadSignature, SignatureExpired):
        return None

    if not isinstance(data, dict) or data.get("role") != "admin":
        return None
    expected_fp = _password_fingerprint(secret_key, pw_hash)
    if not hmac.compare_digest(str(data.get("pw_fp") or ""), expected_fp):
        return None

    try:
        session_id = uuid.UUID(str(data.get("sid") or ""))
    except ValueError:
        return None
    admin_session = db.get(AdminSession, session_id)
    if (
        admin_session is None
        or admin_session.revoked_at is not None
        or not hmac.compare_digest(admin_session.token_hash, _token_hash(token))
        or as_utc_datetime(admin_session.expires_at) <= utc_now()
    ):
        return None
    return admin_session


def _cookie_secure(config: Mapping[str, Any]) -> bool:
    is_prod = str(config.get("FLASK_ENV", "production")).lower() == "production"
    return is_prod or request.is_secure


def set_session_cookie(response: Response, token: str, csrf_token: str, config: Mapping[str, Any]) -> None:
    max_age = max(1, _session_max_age(config))
    secure = _cookie_secure(config)
    response.set_cookie(
        SESSION_COOKIE_NAME,
        token,
        max_age=max_age,
        httponly=True,
        secure=secure,
        samesite="Strict",
        path="/",
    )
    response.set_cookie(
        CSRF_COOKIE_NAME,
        csrf_token,
        max_age=max_age,
        httponly=False,
        secure=secure,
        samesite="Strict",
        path="/",
    )


def clear_session_cookie(response: Response, config: Mapping[str, Any]) -> None:
    secure = _cookie_secure(config)
    response.delete_cookie(
        SESSION_COOKIE_NAME,
        path="/",
        samesite="Strict",
        httponly=True,
        secure=secure,
    )
    response.delete_cookie(
        CSRF_COOKIE_NAME,
        path="/",
        samesite="Strict",
        httponly=False,
        secure=secure,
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


def verify_csrf(admin_session: AdminSession | None = None) -> tuple[bool, str]:
    if not request.headers.get("X-Requested-With", "").strip():
        return False, "Missing required X-Requested-With header."

    req_origin = _extract_request_origin()
    allowed_origins = current_app.config.get("FRONTEND_ORIGINS") or []

    if allowed_origins:
        if req_origin not in allowed_origins:
            return False, "Request origin is not allowed."
    elif req_origin and req_origin != request.host_url.rstrip("/"):
        return False, "Request origin does not match host."

    if admin_session is not None:
        header_token = request.headers.get("X-CSRF-Token", "")
        cookie_token = request.cookies.get(CSRF_COOKIE_NAME, "")
        if (
            not header_token
            or not cookie_token
            or not hmac.compare_digest(header_token, cookie_token)
            or not hmac.compare_digest(_token_hash(header_token), admin_session.csrf_hash)
        ):
            return False, "Missing or invalid CSRF token."

    return True, ""


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = request.cookies.get(SESSION_COOKIE_NAME, "")
        admin_session = load_admin_session(token, current_app.config, get_db())
        if admin_session is None:
            return json_error(401, "unauthorized", "Authentication required.")

        if request.method not in ("GET", "HEAD", "OPTIONS"):
            ok, reason = verify_csrf(admin_session)
            if not ok:
                return json_error(403, "csrf_failed", reason)

        g.admin_session = admin_session
        return fn(*args, **kwargs)

    return wrapper
