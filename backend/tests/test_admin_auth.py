import bcrypt
from sqlalchemy import event, select

from app import create_app
from app.auth import CSRF_COOKIE_NAME, SESSION_COOKIE_NAME, admin_required
from app.db import Base, get_engine_and_session
from app.models import AdminAuditLog, AdminSession, LoginAttempt
from scripts import hash_password as hash_script
from transport_helpers import secure_post


def _make_auth_app(
    tmp_path,
    password="CorrectAdminPassword!2026",
    *,
    enforce_sqlite_foreign_keys=False,
    **extra_cfg,
):
    db_path = tmp_path / "auth_test.db"
    pw_hash = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=4)).decode("utf-8")
    cfg = {
        "TESTING": True,
        "DATABASE_URL": f"sqlite:///{db_path}",
        "SECRET_KEY": "test-secret-key-at-least-32-bytes-long",
        "ADMIN_PASSWORD_HASH": pw_hash,
        "FRONTEND_ORIGIN": "https://openday.example.com",
        "FLASK_ENV": "production",
        "AUTH_FAILURE_DELAY": 0,
    }
    cfg.update(extra_cfg)
    app = create_app(cfg)

    @app.post("/api/admin/protected-action")
    @admin_required
    def protected_action():
        return {"ok": True}, 200

    engine, session_factory = get_engine_and_session(app.config)
    if enforce_sqlite_foreign_keys:
        @event.listens_for(engine, "connect")
        def enable_sqlite_foreign_keys(connection, _):
            cursor = connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    Base.metadata.create_all(engine)
    return app, session_factory


def _csrf_headers(origin="https://openday.example.com"):
    headers = {"X-Requested-With": "XMLHttpRequest"}
    if origin is not None:
        headers["Origin"] = origin
    return headers


def _session_csrf_headers(client):
    headers = _csrf_headers()
    csrf_cookie = client.get_cookie(CSRF_COOKIE_NAME)
    if csrf_cookie is not None:
        headers["X-CSRF-Token"] = csrf_cookie.value
    return headers


def test_correct_password_logs_in_sets_cookie_flags_and_allows_me(tmp_path):
    app, session_factory = _make_auth_app(tmp_path)
    client = app.test_client()

    res = secure_post(
        client,
        "/api/admin/login",
        {"password": "CorrectAdminPassword!2026"},
        headers=_csrf_headers(),
        environ_base={"REMOTE_ADDR": "203.0.113.10"},
    )
    assert res.status_code == 200
    assert res.get_json() == {"authenticated": True}
    assert res.headers.get("X-Robots-Tag") == "noindex, nofollow"
    assert res.headers.get("Cache-Control") == "no-store"

    set_cookie = res.headers.get("Set-Cookie", "")
    assert f"{SESSION_COOKIE_NAME}=" in set_cookie
    assert "HttpOnly" in set_cookie
    assert "Secure" in set_cookie
    assert "SameSite=Strict" in set_cookie
    assert "Path=/" in set_cookie
    assert "Max-Age=28800" in set_cookie
    csrf_cookie = next(
        cookie for cookie in res.headers.getlist("Set-Cookie")
        if f"{CSRF_COOKIE_NAME}=" in cookie
    )
    assert "HttpOnly" not in csrf_cookie
    assert "Secure" in csrf_cookie
    assert "SameSite=Strict" in csrf_cookie

    me = client.get("/api/admin/me")
    assert me.status_code == 200
    assert me.get_json() == {"authenticated": True}
    assert me.headers.get("X-Robots-Tag") == "noindex, nofollow"
    assert me.headers.get("Cache-Control") == "no-store"

    with session_factory() as session:
        attempt = session.scalar(select(LoginAttempt))
        assert attempt is not None
        assert attempt.success is True
        assert attempt.ip_hash != "203.0.113.10"
        assert len(attempt.ip_hash) == 64
        admin_session = session.scalar(select(AdminSession))
        assert admin_session is not None
        assert admin_session.token_hash != client.get_cookie(SESSION_COOKIE_NAME).value
        assert len(admin_session.csrf_hash) == 64
        assert session.scalar(select(AdminAuditLog).where(AdminAuditLog.action == "login")) is not None


def test_login_inserts_session_before_audit_record_when_foreign_keys_are_enforced(tmp_path):
    app, _ = _make_auth_app(tmp_path, enforce_sqlite_foreign_keys=True)
    response = secure_post(
        app.test_client(),
        "/api/admin/login",
        {"password": "CorrectAdminPassword!2026"},
        headers=_csrf_headers(),
    )
    assert response.status_code == 200


def test_wrong_password_rejected_with_generic_message_and_delay(tmp_path, monkeypatch):
    sleep_calls = []
    monkeypatch.setattr("app.routes.admin_auth.time.sleep", lambda s: sleep_calls.append(s))

    app, _ = _make_auth_app(tmp_path, AUTH_FAILURE_DELAY=0.25)
    client = app.test_client()

    res = secure_post(
        client,
        "/api/admin/login",
        {"password": "wrong-password"},
        headers=_csrf_headers(),
    )
    assert res.status_code == 401
    assert res.get_json() == {"code": "invalid_credentials", "error": "Invalid credentials."}
    assert "Set-Cookie" not in res.headers
    assert sleep_calls == [0.25]

    # Over-72-byte password also returns generic 401 cleanly (no bcrypt 500 error).
    res_long = secure_post(
        client,
        "/api/admin/login",
        {"password": "x" * 100},
        headers=_csrf_headers(),
    )
    assert res_long.status_code == 401
    assert res_long.get_json() == {"code": "invalid_credentials", "error": "Invalid credentials."}


def test_expired_and_tampered_tokens_rejected(tmp_path):
    app, _ = _make_auth_app(tmp_path)
    client = app.test_client()

    res = secure_post(
        client,
        "/api/admin/login",
        {"password": "CorrectAdminPassword!2026"},
        headers=_csrf_headers(),
    )
    assert res.status_code == 200
    assert client.get("/api/admin/me").status_code == 200

    # Tampered token must be rejected with 401.
    cookie_val = client.get_cookie(SESSION_COOKIE_NAME).value
    client.set_cookie(SESSION_COOKIE_NAME, cookie_val + "tamper")
    tampered = client.get("/api/admin/me")
    assert tampered.status_code == 401
    assert tampered.headers.get("X-Robots-Tag") == "noindex, nofollow"

    # Expired token must be rejected with 401.
    client.set_cookie(SESSION_COOKIE_NAME, cookie_val)
    app.config["SESSION_MAX_AGE_SECONDS"] = -1
    expired = client.get("/api/admin/me")
    assert expired.status_code == 401


def test_password_hash_rotation_invalidates_existing_sessions(tmp_path):
    app, _ = _make_auth_app(tmp_path)
    client = app.test_client()

    res = secure_post(
        client,
        "/api/admin/login",
        {"password": "CorrectAdminPassword!2026"},
        headers=_csrf_headers(),
    )
    assert res.status_code == 200
    assert client.get("/api/admin/me").status_code == 200

    # Rotate ADMIN_PASSWORD_HASH: existing cookie must immediately fail.
    app.config["ADMIN_PASSWORD_HASH"] = bcrypt.hashpw(
        b"RotatedPassword!2026", bcrypt.gensalt(rounds=4)
    ).decode("utf-8")
    assert client.get("/api/admin/me").status_code == 401


def test_sixth_failed_attempt_returns_429_with_retry_after(tmp_path):
    app, _ = _make_auth_app(tmp_path)
    client = app.test_client()

    for _ in range(5):
        r = secure_post(
            client,
            "/api/admin/login",
            {"password": "bad-password"},
            headers=_csrf_headers(),
            environ_base={"REMOTE_ADDR": "198.51.100.7"},
        )
        assert r.status_code == 401

    blocked = secure_post(
        client,
        "/api/admin/login",
        {"password": "CorrectAdminPassword!2026"},
        headers=_csrf_headers(),
        environ_base={"REMOTE_ADDR": "198.51.100.7"},
    )
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) >= 1
    assert blocked.headers.get("X-Robots-Tag") == "noindex, nofollow"

    # Different IP is not rate-limited.
    other_ip = secure_post(
        client,
        "/api/admin/login",
        {"password": "CorrectAdminPassword!2026"},
        headers=_csrf_headers(),
        environ_base={"REMOTE_ADDR": "198.51.100.8"},
    )
    assert other_ip.status_code == 200


def test_protected_endpoint_requires_cookie_and_logout_clears_it(tmp_path):
    app, session_factory = _make_auth_app(tmp_path)
    client = app.test_client()

    assert client.get("/api/admin/me").status_code == 401
    assert (
        client.post("/api/admin/protected-action", headers=_csrf_headers()).status_code == 401
    )

    login = secure_post(
        client,
        "/api/admin/login",
        {"password": "CorrectAdminPassword!2026"},
        headers=_csrf_headers(),
    )
    assert login.status_code == 200
    assert (
        client.post("/api/admin/protected-action", headers=_session_csrf_headers(client)).status_code == 200
    )

    logout = client.post("/api/admin/logout", headers=_session_csrf_headers(client))
    assert logout.status_code == 200
    assert logout.get_json() == {"authenticated": False}
    assert "Max-Age=0" in logout.headers.get("Set-Cookie", "")
    assert client.get("/api/admin/me").status_code == 401
    with session_factory() as session:
        admin_session = session.scalar(select(AdminSession))
        assert admin_session.revoked_at is not None
        assert session.scalar(select(AdminAuditLog).where(AdminAuditLog.action == "logout")) is not None


def test_csrf_blocks_missing_header_and_bad_origin(tmp_path):
    app, _ = _make_auth_app(tmp_path)
    client = app.test_client()

    # Missing X-Requested-With on login
    r1 = secure_post(
        client,
        "/api/admin/login",
        {"password": "CorrectAdminPassword!2026"},
        headers={"Origin": "https://openday.example.com"},
    )
    assert r1.status_code == 403
    assert r1.get_json()["code"] == "csrf_failed"

    # Wrong Origin on login
    r2 = secure_post(
        client,
        "/api/admin/login",
        {"password": "CorrectAdminPassword!2026"},
        headers=_csrf_headers(origin="https://evil.example.com"),
    )
    assert r2.status_code == 403
    assert r2.get_json()["code"] == "csrf_failed"

    # Log in legitimately, then test missing X-Requested-With on protected POST
    assert (
        secure_post(
            client,
            "/api/admin/login",
            {"password": "CorrectAdminPassword!2026"},
            headers=_csrf_headers(),
        ).status_code
        == 200
    )
    r3 = client.post(
        "/api/admin/protected-action",
        headers={"Origin": "https://openday.example.com"},
    )
    assert r3.status_code == 403
    assert r3.get_json()["code"] == "csrf_failed"
    r4 = client.post(
        "/api/admin/protected-action",
        headers=_csrf_headers(),
    )
    assert r4.status_code == 403
    assert r4.get_json()["code"] == "csrf_failed"


def test_hash_password_script_uses_cost_12():
    hashed = hash_script.hash_password("StrongAdminPassphrase!2026", rounds=12)
    assert hashed.startswith("$2b$12$")
    assert bcrypt.checkpw(b"StrongAdminPassphrase!2026", hashed.encode("utf-8"))
