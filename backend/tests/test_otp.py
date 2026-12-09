from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
import re
import smtplib
import time

from itsdangerous import URLSafeTimedSerializer
from sqlalchemy import func, select, update

from app import create_app
from app.auth import hash_ip
from app.db import Base, get_engine_and_session
from app.models import Attendance, Event, OtpChallenge, RateEvent, SecurityEvent
from app.routes.public import FORM_TOKEN_SALT
from app.time_utils import utc_now
from app.otp_mailer import build_otp_message, smtplib as otp_smtplib
from transport_helpers import secure_post

OTP_SECRET = "test-otp-hmac-secret"
SECRET_KEY = "test-form-secret"
GMAIL_CONFIG = {
    "GMAIL_USER": "club@gmail.com",
    "GMAIL_APP_PASSWORD": "gmail-test-password",
    "MAIL_FROM": "InfoBrains <club@gmail.com>",
}


def _make_app(tmp_path, *, active_huawei=False, **overrides):
    tmp_path.mkdir(parents=True, exist_ok=True)
    app = create_app(
        {
            "TESTING": True,
            "DATABASE_URL": f"sqlite:///{tmp_path / 'otp_test.db'}",
            "SECRET_KEY": SECRET_KEY,
            "OTP_HMAC_SECRET": OTP_SECRET,
            "FRONTEND_ORIGIN": "https://openday.example.test",
            "FLASK_ENV": "development",
            **GMAIL_CONFIG,
            **overrides,
        }
    )
    engine, session_factory = get_engine_and_session(app.config)
    Base.metadata.create_all(engine)
    with session_factory() as session:
        session.add_all(
            [
                Event(slug="game_jam", name="Game Jam", is_active=True),
                Event(slug="huawei_ict", name="Huawei ICT", is_active=active_huawei),
            ]
        )
        session.commit()
    return app, session_factory


def _form_token(age=3.2):
    serializer = URLSafeTimedSerializer(SECRET_KEY, salt=FORM_TOKEN_SALT)
    return serializer.dumps({"issued_at": time.time() - age})


def _request_body(**overrides):
    body = {
        "full_name": "Amine Benali",
        "registration_number": "2025123456",
        "email": "student123@gmail.com",
        "event": "game_jam",
        "speciality": "INFORMATIQUE",
        "lang": "en",
        "form_token": _form_token(),
        "hp": "",
    }
    body.update(overrides)
    return body


def _fake_smtp(monkeypatch, *, fail_with=None):
    sent = []

    class FakeSMTP:
        def __init__(self, *args, **kwargs):
            assert kwargs["timeout"] == 10

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def login(self, user, password):
            assert user == "club@gmail.com"
            assert password == "gmail-test-password"

        def send_message(self, message):
            if fail_with is not None:
                raise fail_with
            sent.append(message)

    monkeypatch.setattr(otp_smtplib, "SMTP_SSL", FakeSMTP)
    return sent


def _code(message):
    plain = message.get_body(preferencelist=("plain",)).get_content()
    match = re.search(r"(?m)^([0-9]{8})$", plain)
    assert match
    return match.group(1)


def _start_challenge(app, payload=None, *, ip="198.51.100.10"):
    client = app.test_client()
    response = secure_post(
        client,
        "/api/otp/request",
        payload or _request_body(),
        headers={"X-Real-IP": ip},
        environ_base={"REMOTE_ADDR": "10.0.0.2"},
    )
    return client, response


def _verify(client, challenge_id, code, *, ip="198.51.100.10"):
    return secure_post(
        client,
        "/api/otp/verify",
        {"challenge_id": challenge_id, "code": code},
        headers={"X-Real-IP": ip},
        environ_base={"REMOTE_ADDR": "10.0.0.2"},
    )


def _resend(client, challenge_id, *, ip="198.51.100.10"):
    return secure_post(
        client,
        "/api/otp/resend",
        {"challenge_id": challenge_id},
        headers={"X-Real-IP": ip},
        environ_base={"REMOTE_ADDR": "10.0.0.2"},
    )


def test_request_and_verify_sends_only_otp_and_consumes_challenge(tmp_path, monkeypatch):
    app, session_factory = _make_app(tmp_path)
    sent = _fake_smtp(monkeypatch)
    client, requested = _start_challenge(app)

    assert requested.status_code == 200
    assert requested.get_json()["expires_in"] == 180
    assert requested.get_json()["resend_after"] == 60
    assert len(sent) == 1
    message = sent[0]
    code = _code(message)
    assert message["Subject"] == f"Your InfoBrains verification code: {code}"
    assert "Your verification code" in message.get_body(preferencelist=("plain",)).get_content()

    verified = _verify(client, requested.get_json()["challenge_id"], code)
    assert verified.status_code == 200
    assert verified.get_json() == {"full_name": "Amine Benali", "event": "game_jam"}

    with session_factory() as session:
        row = session.scalar(select(Attendance))
        challenge = session.scalar(select(OtpChallenge))
        assert row.email == "student123@gmail.com"
        assert row.specialty == "INFORMATIQUE"
        assert row.level is None
        assert row.event == "game_jam"
        assert row.email_verified_at is not None
        assert row.email_status == "sent"
        assert row.email_sent_at is not None
        assert challenge.consumed_at is not None
        assert challenge.full_name is None
        assert challenge.registration_number is None
        assert challenge.speciality is None
        assert challenge.track is None
        assert challenge.level is None
        assert challenge.email is None
        assert challenge.code_hmac == "0" * 64

    assert app.test_client().post("/api/admin/emails/retry").status_code == 404


def test_direct_registration_creates_attendance_without_email_verification(tmp_path):
    app, session_factory = _make_app(tmp_path)
    client = app.test_client()
    payload = _request_body(track="LMD", level="L3")

    response = secure_post(
        client,
        "/api/attendance",
        payload,
        headers={"X-Real-IP": "198.51.100.10"},
        environ_base={"REMOTE_ADDR": "10.0.0.2"},
    )

    assert response.status_code == 200
    assert response.get_json() == {"full_name": "Amine Benali", "event": "game_jam"}
    with session_factory() as session:
        attendance = session.scalar(select(Attendance))
        assert attendance.email == "student123@gmail.com"
        assert attendance.email_status == "pending"
        assert attendance.email_verified_at is None
        assert session.scalar(select(OtpChallenge)) is None

    duplicate = secure_post(
        client,
        "/api/attendance",
        payload,
        headers={"X-Real-IP": "198.51.100.10"},
        environ_base={"REMOTE_ADDR": "10.0.0.2"},
    )
    assert duplicate.status_code == 409
    assert duplicate.get_json() == {"code": "already_registered"}


def test_otp_request_and_verify_persist_ing_first_year(tmp_path, monkeypatch):
    app, session_factory = _make_app(tmp_path)
    sent = _fake_smtp(monkeypatch)
    client, requested = _start_challenge(app, _request_body(track="ING"))

    assert requested.status_code == 200
    with session_factory() as session:
        challenge = session.scalar(select(OtpChallenge))
        assert challenge.track == "ING"
        assert challenge.level == "Y1"

    verified = _verify(client, requested.get_json()["challenge_id"], _code(sent[0]))
    assert verified.status_code == 200
    with session_factory() as session:
        attendance = session.scalar(select(Attendance))
        assert attendance.track == "ING"
        assert attendance.level == "Y1"


def test_resend_invalidates_previous_code_and_email_hourly_limit_applies(
    tmp_path, monkeypatch
):
    app, session_factory = _make_app(tmp_path)
    sent = _fake_smtp(monkeypatch)
    client, requested = _start_challenge(app)
    challenge_id = requested.get_json()["challenge_id"]
    old_code = _code(sent[0])

    blocked = _resend(client, challenge_id)
    assert blocked.status_code == 429
    assert blocked.get_json() == {"code": "rate_limited"}

    with session_factory() as session:
        session.execute(
            update(RateEvent).where(RateEvent.kind == "otp_email").values(
                created_at=utc_now() - timedelta(seconds=61)
            )
        )
        session.commit()

    resent = _resend(client, challenge_id)
    assert resent.status_code == 200
    new_code = _code(sent[1])
    assert new_code != old_code
    assert _verify(client, challenge_id, old_code).get_json() == {"code": "invalid_code"}

    with session_factory() as session:
        session.execute(
            update(RateEvent).where(RateEvent.kind == "otp_email").values(
                created_at=utc_now() - timedelta(seconds=61)
            )
        )
        session.commit()

    blocked_hourly = _resend(client, challenge_id)
    assert blocked_hourly.status_code == 429
    assert blocked_hourly.get_json() == {"code": "rate_limited"}
    assert _verify(client, challenge_id, new_code).status_code == 200


def test_wrong_code_attempts_stop_at_three(tmp_path, monkeypatch):
    app, session_factory = _make_app(tmp_path)
    sent = _fake_smtp(monkeypatch)
    client, requested = _start_challenge(app)
    challenge_id = requested.get_json()["challenge_id"]
    actual_code = _code(sent[0])
    wrong_code = "00000000" if actual_code != "00000000" else "00000001"

    for _ in range(3):
        response = _verify(client, challenge_id, wrong_code)
        assert response.status_code == 400
        assert response.get_json() == {"code": "invalid_code"}
    exhausted = _verify(client, challenge_id, actual_code)
    assert exhausted.status_code == 400
    assert exhausted.get_json() == {"code": "challenge_expired"}

    with session_factory() as session:
        challenge = session.scalar(select(OtpChallenge))
        assert challenge.attempts == 3
        assert session.scalar(select(func.count(SecurityEvent.id))) == 3


def test_expired_challenge_and_closed_event_are_rejected(tmp_path, monkeypatch):
    app, session_factory = _make_app(tmp_path)
    sent = _fake_smtp(monkeypatch)
    client, requested = _start_challenge(app)
    challenge_id = requested.get_json()["challenge_id"]
    code = _code(sent[0])
    with session_factory() as session:
        challenge = session.scalar(select(OtpChallenge))
        challenge.expires_at = utc_now() - timedelta(seconds=1)
        session.commit()
    assert _verify(client, challenge_id, code).get_json() == {"code": "challenge_expired"}

    app2, session_factory2 = _make_app(tmp_path / "second")
    sent2 = _fake_smtp(monkeypatch)
    client2, requested2 = _start_challenge(app2)
    with session_factory2() as session:
        event = session.get(Event, "game_jam")
        event.is_active = False
        session.commit()
    assert _resend(client2, requested2.get_json()["challenge_id"]).get_json() == {
        "code": "event_closed"
    }
    assert _verify(client2, requested2.get_json()["challenge_id"], _code(sent2[0])).get_json() == {
        "code": "event_closed"
    }


def test_same_person_can_register_in_another_event_but_not_twice_in_one(
    tmp_path, monkeypatch
):
    app, _ = _make_app(tmp_path, active_huawei=True, OTP_EMAIL_COOLDOWN_SEC=0)
    sent = _fake_smtp(monkeypatch)
    client, first = _start_challenge(app)
    assert _verify(client, first.get_json()["challenge_id"], _code(sent[0])).status_code == 200

    second_body = _request_body(event="huawei_ict")
    second, requested2 = _start_challenge(app, second_body, ip="198.51.100.11")
    assert requested2.status_code == 200
    assert _verify(second, requested2.get_json()["challenge_id"], _code(sent[1])).status_code == 200

    duplicate_body = _request_body(email="other999@gmail.com")
    _, duplicate = _start_challenge(app, duplicate_body, ip="198.51.100.12")
    assert duplicate.status_code == 409
    assert duplicate.get_json() == {"code": "already_registered"}
    assert len(sent) == 2


def test_ip_limit_uses_visitor_ip_not_proxy_ip(tmp_path, monkeypatch):
    app, session_factory = _make_app(tmp_path, OTP_IP_MAX=3)
    sent = _fake_smtp(monkeypatch)
    client = app.test_client()
    visitor_ip = "203.0.113.42"
    proxy_ips = ("10.0.0.1", "10.0.0.2", "10.0.0.3")
    for index, proxy_ip in enumerate(proxy_ips):
        response = secure_post(
            client,
            "/api/otp/request",
            _request_body(
                registration_number=f"20251234{index:02d}",
                email=f"student{index:03d}@gmail.com",
            ),
            headers={"X-Real-IP": visitor_ip},
            environ_base={"REMOTE_ADDR": proxy_ip},
        )
        assert response.status_code == 200

    blocked = secure_post(
        client,
        "/api/otp/request",
        _request_body(registration_number="2025123499", email="student999@gmail.com"),
        headers={"X-Real-IP": visitor_ip},
        environ_base={"REMOTE_ADDR": "10.0.0.99"},
    )
    assert blocked.status_code == 429
    expected_hash = hash_ip(visitor_ip, SECRET_KEY)
    with session_factory() as session:
        ip_events = session.scalars(
            select(RateEvent).where(RateEvent.kind == "otp_ip")
        ).all()
        assert len(ip_events) == 3
        assert {event.key_hash for event in ip_events} == {expected_hash}
    assert len(sent) == 3


def test_honeypot_and_too_fast_posts_are_silent_fake_success(tmp_path, monkeypatch):
    app, session_factory = _make_app(tmp_path)
    sent = _fake_smtp(monkeypatch)
    client = app.test_client()
    for payload in (
        _request_body(hp="filled"),
        _request_body(form_token=_form_token(age=1)),
    ):
        response = secure_post(client, "/api/otp/request", payload)
        assert response.status_code == 200
        assert response.get_json()["challenge_id"]

    with session_factory() as session:
        assert session.scalar(select(func.count(OtpChallenge.id))) == 0
        assert session.scalar(select(func.count(SecurityEvent.id))) == 2
    assert not sent


def test_smtp_failure_discards_challenge_and_returns_generic_error(tmp_path, monkeypatch, caplog):
    app, session_factory = _make_app(tmp_path)
    _fake_smtp(monkeypatch, fail_with=smtplib.SMTPServerDisconnected("private smtp error"))
    with caplog.at_level("WARNING"):
        _, response = _start_challenge(app)
    assert response.status_code == 503
    assert response.get_json() == {"code": "mail_unavailable"}
    assert "private smtp error" not in caplog.text
    with session_factory() as session:
        assert session.scalar(select(func.count(OtpChallenge.id))) == 0


def test_parallel_wrong_codes_cannot_increment_more_than_three(tmp_path, monkeypatch):
    app, session_factory = _make_app(tmp_path)
    sent = _fake_smtp(monkeypatch)
    client, requested = _start_challenge(app)
    challenge_id = requested.get_json()["challenge_id"]
    actual_code = _code(sent[0])
    wrong_code = "00000000" if actual_code != "00000000" else "00000001"

    def submit_wrong(_):
        with app.test_client() as thread_client:
            response = _verify(thread_client, challenge_id, wrong_code)
            return response.status_code

    with ThreadPoolExecutor(max_workers=6) as executor:
        outcomes = list(executor.map(submit_wrong, range(6)))
    assert all(status == 400 for status in outcomes)
    with session_factory() as session:
        challenge = session.scalar(select(OtpChallenge))
        assert challenge.attempts <= 3


def test_arabic_otp_email_is_rtl_minimal_and_strips_header_newlines():
    message = build_otp_message(
        "student123@gmail.com",
        "12345678",
        "ar",
        {
            **GMAIL_CONFIG,
            "MAIL_FROM": "InfoBrains\r\nBcc: attacker@example.com",
        },
    )
    html_body = message.get_body(preferencelist=("html",)).get_content()
    plain_body = message.get_body(preferencelist=("plain",)).get_content()
    assert message["Subject"] == "Your InfoBrains verification code: 12345678"
    assert all("\r" not in str(value) and "\n" not in str(value) for _, value in message.items())
    assert '<html lang="ar" dir="rtl">' in html_body
    assert "12345678" in plain_body
    assert "expires" not in plain_body
    assert "<img" not in html_body
    assert "<a " not in html_body
