import time

from flask import Blueprint, current_app, g, jsonify, make_response, request

from app.auth import (
    FAILURE_DELAY_SECONDS,
    SESSION_COOKIE_NAME,
    admin_required,
    check_rate_limit,
    clear_session_cookie,
    create_admin_session,
    get_client_ip,
    hash_ip,
    load_admin_session,
    record_login_attempt,
    set_session_cookie,
    verify_admin_password,
    verify_csrf,
)
from app.db import get_db
from app.models import AdminAuditLog
from app.security import json_error
from app.time_utils import utc_now

admin_auth_bp = Blueprint("admin_auth", __name__)


@admin_auth_bp.post("/api/admin/login")
def admin_login():
    ok, reason = verify_csrf()
    if not ok:
        return json_error(403, "csrf_failed", reason)

    data = g.request_json
    if not isinstance(data, dict):
        return json_error(400, "bad_request", "Request body must be a JSON object.")

    unknown = set(data.keys()) - {"password"}
    if unknown:
        return json_error(
            422,
            "validation_error",
            "Validation failed.",
            fields={str(k): "Unknown field is not allowed." for k in sorted(unknown)},
        )

    password = data.get("password")
    if not isinstance(password, str) or not password:
        return json_error(
            422,
            "validation_error",
            "Validation failed.",
            fields={"password": "Password is required."},
        )

    secret_key = str(current_app.config.get("SECRET_KEY") or "")
    pw_hash = str(current_app.config.get("ADMIN_PASSWORD_HASH") or "")
    if not secret_key or not pw_hash:
        return json_error(503, "auth_unavailable", "Admin authentication is not configured.")

    db = get_db()
    ip_hash = hash_ip(get_client_ip(), secret_key)
    retry_after = check_rate_limit(db, ip_hash)
    if retry_after is not None:
        resp, status = json_error(
            429,
            "too_many_requests",
            "Too many failed login attempts. Please try again later.",
        )
        resp.headers["Retry-After"] = str(retry_after)
        return resp, status

    is_valid = verify_admin_password(password, pw_hash)
    record_login_attempt(db, ip_hash, success=is_valid)

    if not is_valid:
        delay = float(current_app.config.get("AUTH_FAILURE_DELAY", FAILURE_DELAY_SECONDS))
        if delay > 0:
            time.sleep(delay)
        return json_error(401, "invalid_credentials", "Invalid credentials.")

    admin_session, token, csrf_token = create_admin_session(db, current_app.config, ip_hash)
    db.flush()
    db.add(AdminAuditLog(session_id=admin_session.id, action="login", detail="login"))
    db.commit()
    resp = make_response(jsonify({"authenticated": True}), 200)
    set_session_cookie(resp, token, csrf_token, current_app.config)
    return resp


@admin_auth_bp.post("/api/admin/logout")
def admin_logout():
    ok, reason = verify_csrf()
    if not ok:
        return json_error(403, "csrf_failed", reason)

    db = get_db()
    token = request.cookies.get(SESSION_COOKIE_NAME, "")
    admin_session = load_admin_session(token, current_app.config, db)
    if admin_session is not None:
        ok, reason = verify_csrf(admin_session)
        if not ok:
            return json_error(403, "csrf_failed", reason)
        admin_session.revoked_at = utc_now()
        db.add(
            AdminAuditLog(
                session_id=admin_session.id,
                action="logout",
                detail="logout",
            )
        )
        db.commit()

    resp = make_response(jsonify({"authenticated": False}), 200)
    clear_session_cookie(resp, current_app.config)
    return resp


@admin_auth_bp.get("/api/admin/me")
@admin_required
def admin_me():
    return jsonify({"authenticated": True}), 200
