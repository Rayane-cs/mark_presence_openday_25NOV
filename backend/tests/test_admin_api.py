import csv
from datetime import datetime, timedelta
import io
import json

import bcrypt
from sqlalchemy import select

from app import create_app
from app.auth import CSRF_COOKIE_NAME
from app.db import Base, get_engine_and_session
from app.models import AdminAuditLog, Attendance, EmailLog, Event
from transport_helpers import encode_json_body, secure_post


ADMIN_PW = "AdminSecretPass!2026"


def _make_admin_app(tmp_path, **extra_cfg):
    db_path = tmp_path / "admin_api_test.db"
    pw_hash = bcrypt.hashpw(ADMIN_PW.encode("utf-8"), bcrypt.gensalt(rounds=4)).decode("utf-8")
    cfg = {
        "TESTING": True,
        "DATABASE_URL": f"sqlite:///{db_path}",
        "SECRET_KEY": "super-secret-signing-key-value",
        "ADMIN_PASSWORD_HASH": pw_hash,
        "FRONTEND_ORIGIN": "https://openday.example.com",
        "FLASK_ENV": "production",
        "AUTH_FAILURE_DELAY": 0,
        "GMAIL_USER": "club@gmail.com",
        "GMAIL_APP_PASSWORD": "gmail-secret-app-password",
        "MAIL_FROM": "InfoBrains <club@gmail.com>",
    }
    cfg.update(extra_cfg)
    app = create_app(cfg)
    engine, session_factory = get_engine_and_session(app.config)
    Base.metadata.create_all(engine)
    return app, session_factory


def _login_client(app):
    client = app.test_client()
    res = secure_post(
        client,
        "/api/admin/login",
        {"password": ADMIN_PW},
        headers={
            "X-Requested-With": "XMLHttpRequest",
            "Origin": "https://openday.example.com",
        },
        environ_base={"REMOTE_ADDR": "198.51.100.42"},
    )
    assert res.status_code == 200
    return client


def _admin_headers(client):
    return {
        "X-Requested-With": "XMLHttpRequest",
        "Origin": "https://openday.example.com",
        "X-CSRF-Token": client.get_cookie(CSRF_COOKIE_NAME).value,
    }


def _seed_sample_data(session_factory):
    base_time = datetime(2026, 11, 25, 9, 0, 0)
    with session_factory() as session:
        rows = [
            Attendance(
                full_name="Amine Benali",
                registration_number="2025/INF-001",
                specialty="INFORMATIQUE",
                level="L3",
                email="amine@example.com",
                email_status="sent",
                email_sent_at=base_time + timedelta(seconds=5),
                created_at=base_time,
            ),
            Attendance(
                full_name="Sara Khelifi",
                registration_number="2025/MATH-002",
                specialty="MATH",
                level="M1",
                email="sara@example.com",
                email_status="failed",
                created_at=base_time + timedelta(minutes=10),
            ),
            Attendance(
                full_name="100% Real_Name",
                registration_number="2025/PHYS-003",
                specialty="PHYS",
                level="L2",
                email="phys@example.com",
                email_status="pending",
                created_at=base_time + timedelta(minutes=20),
            ),
            Attendance(
                full_name="=CMD|'/C calc'!A0",
                registration_number="2025/INF-004",
                specialty="INFORMATIQUE",
                track="ING",
                level="Y1",
                email="csv@example.com",
                email_status="sent",
                email_sent_at=base_time + timedelta(minutes=31),
                created_at=base_time + timedelta(minutes=30),
            ),
        ]
        session.add_all(rows)
        session.flush()
        session.add_all(
            [
                EmailLog(
                    attendance_id=rows[0].id,
                    attempt_no=1,
                    status="sent",
                    provider_message_id="<msg-1@gmail.com>",
                ),
                EmailLog(
                    attendance_id=rows[1].id,
                    attempt_no=1,
                    status="failed",
                    error_message="SMTP timeout",
                ),
            ]
        )
        session.commit()
        return [r.id for r in rows]


def test_all_admin_endpoints_require_session_401(tmp_path):
    app, session_factory = _make_admin_app(tmp_path)
    _seed_sample_data(session_factory)
    client = app.test_client()

    for method, path in (
        ("GET", "/api/admin/attendances"),
        ("GET", "/api/admin/stats"),
        ("GET", "/api/admin/attendances/1"),
        ("GET", "/api/admin/export.csv"),
        ("GET", "/api/admin/events"),
        ("GET", "/api/admin/audit"),
    ):
        headers = (
            {
                "X-Requested-With": "XMLHttpRequest",
                "Origin": "https://openday.example.com",
            }
            if method == "POST"
            else {}
        )
        res = client.open(path, method=method, headers=headers)
        assert res.status_code == 401
        assert res.headers.get("X-Robots-Tag") == "noindex, nofollow"
        assert res.headers.get("Cache-Control") == "no-store"


def test_list_attendances_search_escape_filters_sort_pagination_and_since(tmp_path):
    app, session_factory = _make_admin_app(tmp_path)
    _seed_sample_data(session_factory)
    client = _login_client(app)

    # Default sort is newest first.
    res = client.get("/api/admin/attendances?page=1&page_size=2")
    assert res.status_code == 200
    body = res.get_json()
    assert body["total"] == 4
    assert body["page"] == 1
    assert body["page_size"] == 2
    assert len(body["items"]) == 2
    assert [i["registration_number"] for i in body["items"]] == [
        "2025/INF-004",
        "2025/PHYS-003",
    ]
    assert body["latest_created_at"] == "2026-11-25T09:30:00Z"

    # Page 2 + asc sort
    asc_p2 = client.get("/api/admin/attendances?sort=asc&page=2&page_size=2")
    assert [i["registration_number"] for i in asc_p2.get_json()["items"]] == [
        "2025/PHYS-003",
        "2025/INF-004",
    ]

    # page_size capped at 100
    capped = client.get("/api/admin/attendances?page_size=500")
    assert capped.get_json()["page_size"] == 100

    # UI specialty alias + track + level filters
    filtered = client.get("/api/admin/attendances?specialty=cs&level=l3")
    assert filtered.get_json()["total"] == 1
    ing_filtered = client.get("/api/admin/attendances?track=ing")
    assert ing_filtered.get_json()["total"] == 1
    assert ing_filtered.get_json()["items"][0]["track"] == "ING"
    assert ing_filtered.get_json()["items"][0]["level"] == "Y1"

    # LIKE wildcard escaping: '%' and '_' match literal characters only, not all rows.
    pct_search = client.get("/api/admin/attendances?q=%25")
    assert [i["registration_number"] for i in pct_search.get_json()["items"]] == [
        "2025/PHYS-003"
    ]
    underscore_search = client.get("/api/admin/attendances?q=_")
    assert [i["registration_number"] for i in underscore_search.get_json()["items"]] == [
        "2025/PHYS-003"
    ]

    # Search by registration number
    reg_search = client.get("/api/admin/attendances?q=math-002")
    assert [i["full_name"] for i in reg_search.get_json()["items"]] == ["Sara Khelifi"]

    # Incremental polling via `since`
    since_res = client.get("/api/admin/attendances?since=2026-11-25T09:15:00Z&sort=asc")
    assert since_res.get_json()["total"] == 2
    assert [i["registration_number"] for i in since_res.get_json()["items"]] == [
        "2025/PHYS-003",
        "2025/INF-004",
    ]

    # Invalid query parameters return 422
    assert client.get("/api/admin/attendances?specialty=BAD").status_code == 422
    assert client.get("/api/admin/attendances?track=BAD").status_code == 422
    assert client.get("/api/admin/attendances?since=not-a-date").status_code == 422
    assert client.get("/api/admin/attendances?page=0").status_code == 422


def test_stats_and_detail_endpoints_and_no_sensitive_leaks(tmp_path):
    app, session_factory = _make_admin_app(tmp_path)
    ids = _seed_sample_data(session_factory)
    client = _login_client(app)

    stats = client.get("/api/admin/stats")
    assert stats.status_code == 200
    s = stats.get_json()
    assert s["total"] == 4
    assert s["by_specialty"] == {"INFORMATIQUE": 2, "MATH": 1, "PHYS": 1, "CHIM": 0}
    assert s["by_track"] == {"LMD": 3, "ING": 1}
    assert s["by_level"] == {
        "L1": 0,
        "L2": 1,
        "L3": 1,
        "M1": 1,
        "M2": 0,
        "Y1": 1,
        "Y2": 0,
        "Y3": 0,
    }
    assert s["matrix"]["INFORMATIQUE"]["L3"] == 1
    assert s["matrix"]["INFORMATIQUE"]["Y1"] == 1
    assert s["matrix"]["MATH"]["M1"] == 1
    assert s["matrix"]["PHYS"]["L2"] == 1
    assert s["by_specialty_track_level"]["INFORMATIQUE"]["LMD"]["L3"] == 1
    assert s["by_specialty_track_level"]["INFORMATIQUE"]["ING"]["Y1"] == 1
    assert s["by_email_status"] == {"pending": 1, "sending": 0, "sent": 2, "failed": 1}
    assert s["latest_created_at"] == "2026-11-25T09:30:00Z"

    detail = client.get(f"/api/admin/attendances/{ids[1]}")
    assert detail.status_code == 200
    d = detail.get_json()
    assert d["attendance"]["registration_number"] == "2025/MATH-002"
    assert d["attendance"]["track"] == "LMD"
    assert len(d["email_logs"]) == 1
    assert d["email_logs"][0]["status"] == "failed"
    assert d["email_logs"][0]["error_message"] == "SMTP timeout"

    assert client.get("/api/admin/attendances/999999").status_code == 404

    # Verify zero secret/password/IP leakage across responses.
    combined_dump = json.dumps([s, d, client.get("/api/admin/attendances").get_json()])
    for secret in (
        ADMIN_PW,
        app.config["ADMIN_PASSWORD_HASH"],
        app.config["SECRET_KEY"],
        app.config["GMAIL_APP_PASSWORD"],
        "198.51.100.42",
        "ip_hash",
    ):
        assert secret not in combined_dump


def test_csv_export_bom_injection_protection_filters_and_timezones(tmp_path):
    app, session_factory = _make_admin_app(tmp_path)
    _seed_sample_data(session_factory)
    # Add extra rows covering +, -, @, tab formula triggers.
    with session_factory() as session:
        session.add_all(
            [
                Attendance(
                    full_name="+1+1",
                    registration_number="2025/CHIM-005",
                    specialty="CHIM",
                    level="M2",
                    email="plus@example.com",
                    created_at=datetime(2026, 11, 25, 10, 0, 0),
                ),
                Attendance(
                    full_name="@SUM(A1:A2)",
                    registration_number="2025/CHIM-006",
                    specialty="CHIM",
                    level="M2",
                    email="at@example.com",
                    created_at=datetime(2026, 11, 25, 10, 5, 0),
                ),
            ]
        )
        session.commit()

    client = _login_client(app)
    res = client.get("/api/admin/export.csv?sort=asc")
    assert res.status_code == 200
    assert res.headers.get("Cache-Control") == "no-store"
    assert res.headers.get("X-Robots-Tag") == "noindex, nofollow"
    assert "attachment" in res.headers.get("Content-Disposition", "")
    assert res.data.startswith(b"\xef\xbb\xbf")

    decoded = res.data.decode("utf-8-sig")
    rows = list(csv.reader(io.StringIO(decoded)))
    header = rows[0]
    assert "Program" in header
    assert "level_label" in header
    assert "created_at_utc" in header
    assert "created_at_algiers" in header

    col = {name: idx for idx, name in enumerate(header)}
    # Row 1: 09:00:00Z -> 10:00:00 Africa/Algiers (UTC+1)
    assert rows[1][col["full_name"]] == "Amine Benali"
    assert rows[1][col["Program"]] == "LMD"
    assert rows[1][col["level_label"]] == "L3"
    assert rows[1][col["created_at_utc"]] == "2026-11-25T09:00:00Z"
    assert rows[1][col["created_at_algiers"]] == "2026-11-25 10:00:00"

    ing_row = next(r for r in rows[1:] if r[col["registration_number"]] == "2025/INF-004")
    assert ing_row[col["Program"]] == "ING"
    assert ing_row[col["level"]] == "Y1"
    assert ing_row[col["level_label"]] == "1st year"

    # CSV injection neutralization
    exported_names = {r[col["registration_number"]]: r[col["full_name"]] for r in rows[1:]}
    assert exported_names["2025/INF-004"] == "'=CMD|'/C calc'!A0"
    assert exported_names["2025/CHIM-005"] == "'+1+1"
    assert exported_names["2025/CHIM-006"] == "'@SUM(A1:A2)"

    # Export honors filters (including track)
    filtered_csv = client.get("/api/admin/export.csv?specialty=CHIM")
    filtered_rows = list(csv.reader(io.StringIO(filtered_csv.data.decode("utf-8-sig"))))
    assert len(filtered_rows) == 3  # header + 2 CHIM rows

    ing_csv = client.get("/api/admin/export.csv?track=ING")
    ing_rows = list(csv.reader(io.StringIO(ing_csv.data.decode("utf-8-sig"))))
    assert len(ing_rows) == 2  # header + 1 ING row


def test_legacy_registration_and_confirmation_email_retry_routes_are_removed(tmp_path):
    app, _ = _make_admin_app(tmp_path)
    client = app.test_client()
    assert client.post("/api/attendance").status_code == 404
    assert client.post("/api/admin/emails/retry").status_code == 404


def test_admin_event_settings_attendance_flags_and_audit_are_persisted(tmp_path):
    app, session_factory = _make_admin_app(tmp_path)
    with session_factory() as session:
        session.add_all(
            [
                Event(slug="game_jam", name="Game Jam", is_active=True),
                Event(slug="huawei_ict", name="Huawei ICT", is_active=False),
            ]
        )
        attendance = Attendance(
            event="game_jam",
            full_name="Amine Benali",
            registration_number="2025123456",
            specialty="INFORMATIQUE",
            track="LMD",
            level="L3",
            email="amine@example.com",
            status="valid",
        )
        session.add(attendance)
        session.commit()
        attendance_id = attendance.id

    client = _login_client(app)
    events = client.get("/api/admin/events")
    assert events.status_code == 200
    event_items = events.get_json()["items"]
    assert [(item["slug"], item["name"], item["active"]) for item in event_items] == [
        ("game_jam", "Game Jam", True),
        ("huawei_ict", "Huawei ICT", False),
    ]
    assert all(item["updated_at"].endswith("Z") for item in event_items)

    changed_event = client.patch(
        "/api/admin/events/huawei_ict",
        data=encode_json_body({"active": True}),
        content_type="text/plain",
        headers=_admin_headers(client),
    )
    assert changed_event.status_code == 200
    assert changed_event.get_json()["active"] is True

    missing_csrf = client.patch(
        f"/api/admin/attendances/{attendance_id}/status",
        data=encode_json_body({"status": "fake"}),
        content_type="text/plain",
        headers={"X-Requested-With": "XMLHttpRequest", "Origin": "https://openday.example.com"},
    )
    assert missing_csrf.status_code == 403

    flagged = client.patch(
        f"/api/admin/attendances/{attendance_id}/status",
        data=encode_json_body({"status": "fake"}),
        content_type="text/plain",
        headers=_admin_headers(client),
    )
    assert flagged.status_code == 200
    assert flagged.get_json()["status"] == "fake"

    invalid_flag = client.patch(
        f"/api/admin/attendances/{attendance_id}/status",
        data=encode_json_body({"status": []}),
        content_type="text/plain",
        headers=_admin_headers(client),
    )
    assert invalid_flag.status_code == 422

    with session_factory() as session:
        event = session.get(Event, "huawei_ict")
        row = session.get(Attendance, attendance_id)
        assert event.is_active is True
        assert event.updated_by
        assert row.status == "fake"
        assert row.status_changed_at is not None
        assert session.scalar(
            select(AdminAuditLog).where(AdminAuditLog.action == "event_updated")
        ) is not None
        assert session.scalar(
            select(AdminAuditLog).where(AdminAuditLog.action == "attendance_flag")
        ) is not None

    audit = client.get("/api/admin/audit")
    assert audit.status_code == 200
    actions = [item["action"] for item in audit.get_json()["items"]]
    assert "login" in actions
    assert "event_updated" in actions
    assert "attendance_flag" in actions
