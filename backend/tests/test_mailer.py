from datetime import timedelta
import smtplib
import threading

import pytest
from sqlalchemy import select

from app import create_app, mailer
from app.db import Base, get_engine_and_session
from app.models import Attendance, EmailLog
from transport_helpers import secure_post
from app.time_utils import utc_now
from scripts import send_test_email


def _smtp_config(**overrides):
    cfg = {
        "GMAIL_USER": "club@gmail.com",
        "GMAIL_APP_PASSWORD": "super-secret-app-password",
        "MAIL_FROM": "InfoBrains <club@gmail.com>",
        "EVENT_NAME": "InfoBrains Open Day 2026",
        "EVENT_DATE": "2026-11-25",
        "EVENT_LOCATION": "USTHB Auditorium",
    }
    cfg.update(overrides)
    return cfg


def _make_app(tmp_path, **extra_cfg):
    db_path = tmp_path / "mailer_test.db"
    cfg = {"TESTING": True, "DATABASE_URL": f"sqlite:///{db_path}"}
    cfg.update(_smtp_config())
    cfg.update(extra_cfg)
    app = create_app(cfg)
    engine, session_factory = get_engine_and_session(app.config)
    Base.metadata.create_all(engine)
    return app, session_factory


def _attendance_payload(**overrides):
    data = {
        "full_name": "Amine Benali",
        "registration_number": "2025/INF-101",
        "specialty": "cs",
        "level": "L3",
        "email": "amine@example.com",
    }
    data.update(overrides)
    return data


def test_post_attendance_sends_gmail_smtp_and_records_email_log(tmp_path, monkeypatch):
    app, session_factory = _make_app(tmp_path)
    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=None, context=None):
            self.host = host
            self.port = port
            self.timeout = timeout
            self.context = context

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def login(self, user, password):
            assert user == "club@gmail.com"
            assert password == "super-secret-app-password"

        def send_message(self, msg):
            sent_messages.append((self.host, self.port, self.timeout, msg))

    monkeypatch.setattr(smtplib, "SMTP_SSL", FakeSMTP)

    res = secure_post(app.test_client(), "/api/attendance", _attendance_payload())
    assert res.status_code == 201
    body = res.get_json()
    assert body["email_status"] == "sent"

    assert len(sent_messages) == 1
    host, port, timeout, msg = sent_messages[0]
    assert host == "smtp.gmail.com"
    assert port == 465
    assert timeout == 8
    assert msg["Subject"] == "Attendance confirmed: InfoBrains Open Day 2026 | InfoBrains"
    assert msg["Message-ID"]

    text_part = msg.get_body(preferencelist=("plain",))
    html_part = msg.get_body(preferencelist=("html",))
    assert text_part is not None
    assert html_part is not None
    plain_text = text_part.get_content()
    html_text = html_part.get_content()
    assert "Amine Benali" in plain_text
    assert "2025/INF-101" in plain_text
    assert "Program: LMD" in plain_text
    assert "Level: L3" in plain_text
    assert "InfoBrains Open Day 2026" in plain_text
    assert "USTHB Auditorium" in plain_text
    assert "<script" not in html_text
    assert "max-width:600px" in html_text

    with session_factory() as session:
        row = session.scalar(select(Attendance))
        log = session.scalar(select(EmailLog))
        assert row.email_status == "sent"
        assert row.email_sent_at is not None
        assert log.attendance_id == row.id
        assert log.attempt_no == 1
        assert log.status == "sent"
        assert log.provider_message_id == msg["Message-ID"]
        assert log.error_message is None


@pytest.mark.parametrize(
    "exc",
    [
        smtplib.SMTPAuthenticationError(
            535, b"5.7.8 Bad credentials for super-secret-app-password"
        ),
        TimeoutError("timed out connecting to smtp.gmail.com"),
    ],
)
def test_smtp_auth_error_and_timeout_keep_attendance_and_mark_failed(
    tmp_path, monkeypatch, exc
):
    app, session_factory = _make_app(tmp_path)

    class FailingSMTP:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def login(self, user, password):
            if isinstance(exc, smtplib.SMTPAuthenticationError):
                raise exc

        def send_message(self, msg):
            raise exc

    monkeypatch.setattr(smtplib, "SMTP_SSL", FailingSMTP)

    res = secure_post(app.test_client(), "/api/attendance", _attendance_payload())
    assert res.status_code == 201
    assert res.get_json()["email_status"] == "failed"

    with session_factory() as session:
        row = session.scalar(select(Attendance))
        log = session.scalar(select(EmailLog))
        assert row is not None
        assert row.email_status == "failed"
        assert row.email_sent_at is None
        assert log.attempt_no == 1
        assert log.status == "failed"
        assert log.provider_message_id is None
        assert "super-secret-app-password" not in (log.error_message or "")


def test_duplicate_registration_does_not_send_second_email(tmp_path, monkeypatch):
    app, _ = _make_app(tmp_path)
    send_count = 0

    class CountingSMTP:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def login(self, user, password):
            pass

        def send_message(self, msg):
            nonlocal send_count
            send_count += 1

    monkeypatch.setattr(smtplib, "SMTP_SSL", CountingSMTP)
    client = app.test_client()

    r1 = secure_post(client, "/api/attendance", _attendance_payload())
    r2 = secure_post(
        client,
        "/api/attendance",
        _attendance_payload(registration_number=" 2025 / inf - 101 "),
    )

    assert r1.status_code == 201
    assert r2.status_code == 409
    assert send_count == 1


def test_concurrent_calls_send_only_one_email(tmp_path, monkeypatch):
    app, session_factory = _make_app(tmp_path)
    with session_factory() as session:
        row = Attendance(
            full_name="Concurrent Student",
            registration_number="2025/CONC-1",
            specialty="INFORMATIQUE",
            level="L3",
            email="conc@example.com",
        )
        session.add(row)
        session.commit()
        attendance_id = row.id

    in_smtp = threading.Event()
    allow_finish = threading.Event()
    send_count = 0
    count_lock = threading.Lock()

    class BarrierSMTP:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def login(self, user, password):
            pass

        def send_message(self, msg):
            nonlocal send_count
            with count_lock:
                send_count += 1
            in_smtp.set()
            allow_finish.wait(timeout=3)

    monkeypatch.setattr(smtplib, "SMTP_SSL", BarrierSMTP)

    outcomes = []

    def worker(wait_for_first: bool):
        if wait_for_first:
            in_smtp.wait(timeout=3)
        with session_factory() as s:
            outcomes.append(
                mailer.send_attendance_confirmation(attendance_id, s, config=app.config)
            )

    t1 = threading.Thread(target=worker, args=(False,))
    t2 = threading.Thread(target=worker, args=(True,))
    t1.start()
    t2.start()
    t2.join(timeout=4)
    allow_finish.set()
    t1.join(timeout=4)

    assert send_count == 1
    assert sorted(outcomes) == ["sent", "skipped"]

    with session_factory() as session:
        logs = session.scalars(select(EmailLog)).all()
        assert len(logs) == 1
        assert logs[0].status == "sent"


def test_malicious_names_are_html_escaped_and_newline_injection_blocked():
    cfg = _smtp_config()
    msg, _ = mailer.build_confirmation_message(
        full_name='<script>alert("xss")</script> Ali\r\nBcc: evil@attacker.com',
        registration_number="2025/XSS-1",
        specialty="INFORMATIQUE",
        level="L1",
        email="student@example.com",
        config=cfg,
    )

    raw = msg.as_string()
    assert "Bcc" not in msg
    assert "\nBcc:" not in raw
    html_text = msg.get_body(preferencelist=("html",)).get_content()
    assert "<script>" not in html_text
    assert "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;" in html_text

    # Raw newline injection in recipient email must be rejected outright.
    with pytest.raises(ValueError, match="header"):
        mailer.build_confirmation_message(
            full_name="Ali",
            registration_number="2025/INJ-1",
            specialty="MATH",
            level="L2",
            email="student@example.com\r\nBcc: evil@attacker.com",
            config=cfg,
        )


def test_confirmation_email_shows_program_and_human_level_label():
    cfg = _smtp_config()
    ing_msg, _ = mailer.build_confirmation_message(
        full_name="Yasmine Khelifi",
        registration_number="2025/ING-042",
        specialty="INFORMATIQUE",
        track="ING",
        level="Y2",
        email="yasmine@example.com",
        config=cfg,
    )
    ing_plain = ing_msg.get_body(preferencelist=("plain",)).get_content()
    ing_html = ing_msg.get_body(preferencelist=("html",)).get_content()
    assert "- Program: ING" in ing_plain
    assert "- Level: 2nd year" in ing_plain
    assert "ING" in ing_html
    assert "2nd year" in ing_html
    assert "Y2" not in ing_plain
    assert "Y2" not in ing_html

    lmd_msg, _ = mailer.build_confirmation_message(
        full_name="Karim Mansouri",
        registration_number="2025/MATH-010",
        specialty="MATH",
        track="LMD",
        level="L2",
        email="karim@example.com",
        config=cfg,
    )
    lmd_plain = lmd_msg.get_body(preferencelist=("plain",)).get_content()
    assert "- Program: LMD" in lmd_plain
    assert "- Level: L2" in lmd_plain


def test_retry_failed_emails_and_stuck_sending_recovery(tmp_path, monkeypatch):
    app, session_factory = _make_app(tmp_path)

    with session_factory() as session:
        failed_row = Attendance(
            full_name="Failed Once",
            registration_number="2025/RET-1",
            specialty="MATH",
            level="L2",
            email="failed@example.com",
            email_status="failed",
        )
        stuck_row = Attendance(
            full_name="Stuck Sending",
            registration_number="2025/RET-2",
            specialty="PHYS",
            level="M1",
            email="stuck@example.com",
            email_status="sending",
            created_at=utc_now() - timedelta(minutes=6),
        )
        fresh_sending = Attendance(
            full_name="In Flight",
            registration_number="2025/RET-3",
            specialty="CHIM",
            level="L1",
            email="inflight@example.com",
            email_status="sending",
            created_at=utc_now(),
        )
        session.add_all([failed_row, stuck_row, fresh_sending])
        session.flush()
        session.add(
            EmailLog(
                attendance_id=failed_row.id,
                attempt_no=1,
                status="failed",
                error_message="Previous timeout",
            )
        )
        session.commit()
        failed_id = failed_row.id
        stuck_id = stuck_row.id
        fresh_id = fresh_sending.id

    sent_to = []

    class RetrySMTP:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def login(self, user, password):
            pass

        def send_message(self, msg):
            sent_to.append(msg["To"])

    monkeypatch.setattr(smtplib, "SMTP_SSL", RetrySMTP)

    with session_factory() as session:
        summary = mailer.retry_failed_emails(10, session, config=app.config)

    assert summary == {"recovered": 1, "attempted": 2, "sent": 2, "failed": 0, "skipped": 0}
    assert len(sent_to) == 2

    with session_factory() as session:
        assert session.get(Attendance, failed_id).email_status == "sent"
        assert session.get(Attendance, stuck_id).email_status == "sent"
        assert session.get(Attendance, fresh_id).email_status == "sending"

        failed_logs = session.scalars(
            select(EmailLog)
            .where(EmailLog.attendance_id == failed_id)
            .order_by(EmailLog.attempt_no)
        ).all()
        assert [log.attempt_no for log in failed_logs] == [1, 2]
        assert [log.status for log in failed_logs] == ["failed", "sent"]

        stuck_logs = session.scalars(
            select(EmailLog)
            .where(EmailLog.attendance_id == stuck_id)
            .order_by(EmailLog.attempt_no)
        ).all()
        assert [log.attempt_no for log in stuck_logs] == [1, 2]
        assert [log.status for log in stuck_logs] == ["failed", "sent"]


def test_send_test_email_cli_script(monkeypatch, capsys):
    for key, val in _smtp_config().items():
        monkeypatch.setenv(key, val)

    sent = []

    class CLISMTP:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def login(self, user, password):
            pass

        def send_message(self, msg):
            sent.append(msg)

    monkeypatch.setattr(smtplib, "SMTP_SSL", CLISMTP)

    exit_code = send_test_email.main(["student@example.com"])
    assert exit_code == 0
    assert len(sent) == 1
    out = capsys.readouterr().out
    assert "student@example.com" in out
    assert "super-secret-app-password" not in out
