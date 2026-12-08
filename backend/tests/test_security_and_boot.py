from datetime import datetime, timedelta, timezone
from pathlib import Path

from flask import g
import pytest
from sqlalchemy.pool import NullPool

from app import create_app
from app.db import Base, build_connect_args, get_db, get_engine_and_session, normalize_db_url
from app.models import Attendance, Event
from app.time_utils import to_utc_iso
from transport_helpers import encode_json_body, secure_post


EXPECTED_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Cache-Control": "no-store",
}


def test_app_boots_with_missing_optional_env(monkeypatch):
    for key in (
        "DATABASE_URL",
        "SECRET_KEY",
        "ADMIN_PASSWORD_HASH",
        "GMAIL_USER",
        "GMAIL_APP_PASSWORD",
        "MAIL_FROM",
        "FRONTEND_ORIGIN",
        "SESSION_HOURS",
    ):
        monkeypatch.delenv(key, raising=False)

    app = create_app({"TESTING": True})
    client = app.test_client()
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.get_json() == {"status": "ok"}

    # Vercel entrypoint module also imports cleanly with empty env.
    import api.index as vercel_entry

    assert vercel_entry.app is not None


def test_security_headers_present_on_all_responses():
    app = create_app({"TESTING": True, "FRONTEND_ORIGIN": "https://openday.example.com"})
    client = app.test_client()

    for res in (
        client.get("/api/health"),
        client.get("/api/does-not-exist"),
        client.post("/api/health"),
        client.options(
            "/api/health",
            headers={
                "Origin": "https://openday.example.com",
                "Access-Control-Request-Method": "GET",
            },
        ),
    ):
        for header, expected in EXPECTED_HEADERS.items():
            assert res.headers.get(header) == expected


def test_cors_allows_configured_origin_and_rejects_others():
    app = create_app({"TESTING": True, "FRONTEND_ORIGIN": "https://openday.example.com/"})
    client = app.test_client()

    allowed = client.get("/api/health", headers={"Origin": "https://openday.example.com"})
    assert allowed.status_code == 200
    assert allowed.headers.get("Access-Control-Allow-Origin") == "https://openday.example.com"
    assert allowed.headers.get("Access-Control-Allow-Credentials") == "true"

    rejected_get = client.get("/api/health", headers={"Origin": "https://evil.example.com"})
    assert rejected_get.status_code == 200
    assert "Access-Control-Allow-Origin" not in rejected_get.headers

    rejected_opt = client.options(
        "/api/health",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert "Access-Control-Allow-Origin" not in rejected_opt.headers


def test_admin_csrf_header_is_allowed_for_configured_patch_preflight():
    app = create_app({"TESTING": True, "FRONTEND_ORIGIN": "https://openday.example.com"})
    response = app.test_client().options(
        "/api/admin/events/game_jam",
        headers={
            "Origin": "https://openday.example.com",
            "Access-Control-Request-Method": "PATCH",
            "Access-Control-Request-Headers": "content-type,x-requested-with,x-csrf-token",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("Access-Control-Allow-Origin") == "https://openday.example.com"
    assert "x-csrf-token" in response.headers.get("Access-Control-Allow-Headers", "").lower()


def test_cors_ignores_wildcard_and_empty_origin():
    app = create_app({"TESTING": True, "FRONTEND_ORIGIN": "*"})
    res = app.test_client().get("/api/health", headers={"Origin": "https://any.example.com"})
    assert "Access-Control-Allow-Origin" not in res.headers


def test_consistent_json_errors_and_no_stack_trace_leak():
    app = create_app(
        {
            "TESTING": True,
            "PROPAGATE_EXCEPTIONS": False,
            "MAX_CONTENT_LENGTH": 64,
        }
    )

    @app.get("/api/boom")
    def boom():
        raise RuntimeError("secret-db-password-leak")

    @app.post("/api/echo")
    def echo():
        return g.request_json, 200

    client = app.test_client()

    r404 = client.get("/api/missing")
    assert r404.status_code == 404
    assert r404.get_json() == {"code": "not_found", "error": "Resource not found."}

    r405 = client.delete("/api/health")
    assert r405.status_code == 405
    assert r405.get_json() == {"code": "method_not_allowed", "error": "Method not allowed."}

    r413 = client.post("/api/echo", data="x" * 128, content_type="text/plain")
    assert r413.status_code == 400
    assert r413.get_json() == {"code": "invalid_request"}

    r500 = client.get("/api/boom")
    assert r500.status_code == 500
    assert r500.get_json() == {"code": "internal_error", "error": "Internal server error."}
    assert "secret-db-password-leak" not in r500.get_data(as_text=True)
    assert "Traceback" not in r500.get_data(as_text=True)


def test_hex_transport_requires_small_strict_utf8_json_object():
    app = create_app({"TESTING": True, "MAX_CONTENT_LENGTH": 4608})

    @app.post("/api/echo")
    def echo():
        return g.request_json, 200

    client = app.test_client()
    valid = secure_post(client, "/api/echo", {"name": "علي"})
    assert valid.status_code == 200
    assert valid.get_json() == {"name": "علي"}

    for body, content_type in (
        ("{}", "application/json"),
        ("7", "text/plain"),
        ("7b7d00", "text/plain"),
        ("7b2278223a312c2278223a327d", "text/plain"),
        (encode_json_body({"x": "a" * 2045}), "text/plain"),
        (encode_json_body([]), "text/plain"),
    ):
        response = client.post("/api/echo", data=body, content_type=content_type)
        assert response.status_code == 400
        assert response.get_json() == {"code": "invalid_request"}


def test_public_config_lists_only_active_events_and_issues_signed_form_token(tmp_path):
    app = create_app(
        {
            "TESTING": True,
            "DATABASE_URL": f"sqlite:///{tmp_path / 'public-config.db'}",
            "SECRET_KEY": "test-form-secret",
        }
    )
    engine, session_factory = get_engine_and_session(app.config)
    Base.metadata.create_all(engine)
    with session_factory() as session:
        session.add_all(
            [
                Event(slug="game_jam", name="Game Jam", is_active=True),
                Event(slug="huawei_ict", name="Huawei ICT", is_active=False),
            ]
        )
        session.commit()

    response = app.test_client().get("/api/public/config")
    assert response.status_code == 200
    body = response.get_json()
    assert body["events"] == [
        {"slug": "game_jam", "name": "Game Jam", "active": True},
        {"slug": "huawei_ict", "name": "Huawei ICT", "active": False},
    ]
    assert body["form_token"]


def test_db_url_postgres_nullpool_and_session_teardown(tmp_path):
    assert normalize_db_url("postgres://u:p@host:6543/db") == (
        "postgresql+psycopg://u:p@host:6543/db"
    )
    assert normalize_db_url("postgresql://u:p@host:6543/db") == (
        "postgresql+psycopg://u:p@host:6543/db"
    )
    assert normalize_db_url("postgresql+psycopg://u:p@host:6543/db") == (
        "postgresql+psycopg://u:p@host:6543/db"
    )
    assert build_connect_args("postgresql+psycopg://u:p@host:6543/db") == {
        "sslmode": "require",
        "prepare_threshold": None,
    }
    assert build_connect_args("sqlite:///test.db") == {}
    with pytest.raises(RuntimeError, match="DATABASE_URL is not configured"):
        normalize_db_url("")
    with pytest.raises(RuntimeError, match="Unsupported DATABASE_URL scheme"):
        normalize_db_url("mysql://u:p@host:3306/db")

    db_file = tmp_path / "test.db"
    app = create_app({"TESTING": True, "DATABASE_URL": f"sqlite:///{db_file}"})
    engine, _ = get_engine_and_session(app.config)
    assert isinstance(engine.pool, NullPool)
    assert engine.pool._pre_ping is True

    # Verify lazy reuse returns the exact same engine for identical config.
    engine2, _ = get_engine_and_session(app.config)
    assert engine2 is engine

    Base.metadata.create_all(engine)

    closed_flags = []

    @app.get("/api/db-check")
    def db_check():
        session = get_db()
        orig_close = session.close
        session.close = lambda: (closed_flags.append(True), orig_close())[1]
        row = Attendance(
            full_name="Test Student",
            registration_number="TEST-1001",
            specialty="INFORMATIQUE",
            level="L3",
            email="test@example.com",
        )
        session.add(row)
        session.commit()
        return row.to_dict(), 200

    res = app.test_client().get("/api/db-check")
    assert res.status_code == 200
    assert closed_flags == [True]
    data = res.get_json()
    assert data["created_at"].endswith("Z")


def test_postgres_schema_has_identity_utc_and_rls():
    schema = (
        Path(__file__).resolve().parents[2] / "database" / "schema.sql"
    ).read_text(encoding="utf-8").lower()

    assert schema.count("generated by default as identity") == 3
    assert schema.count("timestamptz not null") == 3
    assert "email_sent_at timestamptz null" in schema
    assert "constraint uq_registration unique (registration_number)" in schema
    for table in ("attendances", "email_logs", "login_attempts"):
        assert f"alter table {table} enable row level security" in schema
    assert "create policy" not in schema
    assert "`" not in schema
    assert not any(token in schema for token in ("auto_increment", "datetime", "engine=", "charset"))


def test_to_utc_iso_converts_aware_and_naive_datetimes():
    assert to_utc_iso(None) is None
    naive = datetime(2026, 11, 25, 9, 30, 0)
    assert to_utc_iso(naive) == "2026-11-25T09:30:00Z"

    algiers_tz = timezone(timedelta(hours=1))
    algiers_dt = datetime(2026, 11, 25, 10, 30, 0, tzinfo=algiers_tz)
    assert to_utc_iso(algiers_dt) == "2026-11-25T09:30:00Z"
