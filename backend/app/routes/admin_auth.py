import time

from flask import Blueprint, current_app, jsonify, make_response, request

from app.auth import (
    FAILURE_DELAY_SECONDS,
    admin_required,
    check_rate_limit,
    clear_session_cookie,
    create_session_token,
    get_client_ip,
    hash_ip,
    record_login_attempt,
    set_session_cookie,
    verify_admin_password,
    verify_csrf,
)
from app.db import get_db
from app.security import json_error

admin_auth_bp = Blueprint("admin_auth", __name__)


@admin_auth_bp.post("/api/admin/login")
def admin_login():
    ok, reason = verify_csrf()
    if not ok:
        return json_error(403, "csrf_failed", reason)

    if not request.is_json:
        return json_error(415, "unsupported_media_type", "Content-Type must be application/json.")

    data = request.get_json(silent=True)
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

    token = create_session_token(current_app.config)
    resp = make_response(jsonify({"authenticated": True}), 200)
    set_session_cookie(resp, token, current_app.config)
    return resp


@admin_auth_bp.post("/api/admin/logout")
def admin_logout():
    ok, reason = verify_csrf()
    if not ok:
        return json_error(403, "csrf_failed", reason)

    resp = make_response(jsonify({"authenticated": False}), 200)
    clear_session_cookie(resp, current_app.config)
    return resp


@admin_auth_bp.get("/api/admin/me")
@admin_required
def admin_me():
    return jsonify({"authenticated": True}), 200
