from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app import create_app
from app.db import Base, get_engine_and_session
from app.models import (
    AdminAuditLog,
    AdminSession,
    Attendance,
    Event,
    LoginAttempt,
    OtpChallenge,
    RateEvent,
    SecurityEvent,
)
from scripts.purge_sensitive_data import purge_expired_records


def test_purge_reports_then_removes_only_expired_operational_records(tmp_path):
    now = datetime(2026, 12, 9, 12, 0, tzinfo=timezone.utc)
    app = create_app(
        {
            "TESTING": True,
            "DATABASE_URL": f"sqlite:///{tmp_path / 'purge.db'}",
        }
    )
    engine, session_factory = get_engine_and_session(app.config)
    Base.metadata.create_all(engine)

    with session_factory() as session:
        session.add(Event(slug="game_jam", name="Game Jam", is_active=True))
        session.flush()
        expired_session = AdminSession(
            token_hash="a" * 64,
            csrf_hash="b" * 64,
            ip_hash="c" * 64,
            expires_at=now - timedelta(minutes=1),
        )
        current_session = AdminSession(
            token_hash="d" * 64,
            csrf_hash="e" * 64,
            ip_hash="f" * 64,
            expires_at=now + timedelta(hours=1),
        )
        session.add_all([expired_session, current_session])
        session.flush()
        session.add_all(
            [
                OtpChallenge(
                    event="game_jam",
                    full_name="Expired Person",
                    registration_number="123456",
                    speciality="MATH",
                    email="expired@gmail.com",
                    lang="en",
                    code_hmac="0" * 64,
                    expires_at=now - timedelta(minutes=1),
                    ip_hash="1" * 64,
                ),
                OtpChallenge(
                    event="game_jam",
                    full_name="Current Person",
                    registration_number="654321",
                    speciality="MATH",
                    email="current@gmail.com",
                    lang="en",
                    code_hmac="0" * 64,
                    expires_at=now + timedelta(minutes=1),
                    ip_hash="2" * 64,
                ),
                RateEvent(kind="otp_ip", key_hash="3" * 64, created_at=now - timedelta(days=2)),
                RateEvent(kind="otp_ip", key_hash="4" * 64, created_at=now),
                LoginAttempt(ip_hash="5" * 64, attempted_at=now - timedelta(days=2)),
                LoginAttempt(ip_hash="6" * 64, attempted_at=now),
                SecurityEvent(kind="old", ip_hash="7" * 64, detail="old", created_at=now - timedelta(days=31)),
                SecurityEvent(kind="new", ip_hash="8" * 64, detail="new", created_at=now),
                Attendance(
                    event="game_jam",
                    full_name="Keep Attendance",
                    registration_number="20260001",
                    specialty="MATH",
                    level="L3",
                    email="keep@gmail.com",
                ),
                AdminAuditLog(
                    session_id=expired_session.id,
                    action="login",
                    detail="keep audit",
                    created_at=now - timedelta(days=90),
                ),
            ]
        )
        session.commit()

        report = purge_expired_records(session, now=now)
        assert report == {
            "otp_challenges": 1,
            "rate_events": 1,
            "login_attempts": 1,
            "admin_sessions": 1,
            "security_events": 1,
        }
        assert session.scalar(select(OtpChallenge).where(OtpChallenge.full_name == "Expired Person"))
        assert len(session.scalars(select(AdminSession)).all()) == 2

        deleted = purge_expired_records(session, now=now, apply=True)
        assert deleted == report
        assert session.scalar(select(OtpChallenge).where(OtpChallenge.full_name == "Expired Person")) is None
        assert session.scalar(select(OtpChallenge).where(OtpChallenge.full_name == "Current Person")) is not None
        assert len(session.scalars(select(AdminSession)).all()) == 1
        assert session.scalar(select(Attendance).where(Attendance.full_name == "Keep Attendance")) is not None
        assert session.scalar(select(AdminAuditLog).where(AdminAuditLog.detail == "keep audit")) is not None
