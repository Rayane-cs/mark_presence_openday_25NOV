from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    Boolean,
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Integer,
    String,
    Text,
    Uuid,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.time_utils import to_utc_iso

BIGINT_TYPE = BigInteger().with_variant(Integer, "sqlite")


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        CheckConstraint("slug IN ('game_jam', 'huawei_ict')", name="chk_events_slug"),
    )

    slug: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    updated_by: Mapped[str | None] = mapped_column(Text, nullable=True)


class Attendance(Base):
    __tablename__ = "attendances"
    __table_args__ = (
        UniqueConstraint(
            "event", "registration_number", name="uq_attendance_event_registration"
        ),
        UniqueConstraint("event", "email", name="uq_attendance_event_email"),
        CheckConstraint(
            "specialty IN ('INFORMATIQUE', 'MATH', 'PHYS', 'CHIM')",
            name="chk_attendances_specialty",
        ),
        CheckConstraint(
            "track IN ('LMD', 'ING')",
            name="chk_attendances_track",
        ),
        CheckConstraint(
            "(track = 'LMD' AND level IN ('L1', 'L2', 'L3', 'M1', 'M2')) "
            "OR (track = 'ING' AND level IN ('Y1', 'Y2', 'Y3'))",
            name="chk_attendances_track_level",
        ),
        CheckConstraint(
            "track = 'LMD' OR specialty = 'INFORMATIQUE'",
            name="chk_attendances_ing_informatique",
        ),
        CheckConstraint(
            "email_status IN ('pending', 'sending', 'sent', 'failed')",
            name="chk_attendances_email_status",
        ),
        CheckConstraint("status IN ('valid', 'spam', 'fake')", name="chk_attendances_status"),
        CheckConstraint("lang IN ('en', 'ar')", name="chk_attendances_lang"),
    )

    id: Mapped[int] = mapped_column(BIGINT_TYPE, Identity(), primary_key=True)
    event: Mapped[str] = mapped_column(
        String(32), ForeignKey("events.slug"), nullable=False, default="game_jam",
        server_default=text("'game_jam'")
    )
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    registration_number: Mapped[str] = mapped_column(String(30), nullable=False)
    specialty: Mapped[str] = mapped_column(String(20), nullable=False)
    track: Mapped[str] = mapped_column(
        String(3), nullable=False, default="LMD", server_default=text("'LMD'")
    )
    level: Mapped[str | None] = mapped_column(String(2), nullable=True)
    email: Mapped[str] = mapped_column(String(254), nullable=False)
    email_status: Mapped[str] = mapped_column(
        String(10), nullable=False, default="pending", server_default=text("'pending'")
    )
    status: Mapped[str] = mapped_column(
        String(10), nullable=False, default="valid", server_default=text("'valid'")
    )
    status_changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    lang: Mapped[str] = mapped_column(
        String(2), nullable=False, default="en", server_default=text("'en'")
    )
    email_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )

    email_logs: Mapped[list["EmailLog"]] = relationship(
        back_populates="attendance", cascade="all, delete-orphan"
    )

    def to_public_dict(self) -> dict:
        return {
            "full_name": self.full_name,
            "registration_number": self.registration_number,
            "specialty": self.specialty,
            "track": self.track,
            "level": self.level,
            "email": self.email,
            "event": self.event,
            "created_at": to_utc_iso(self.created_at),
            "email_status": self.email_status,
            "status": self.status,
            "lang": self.lang,
        }

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            **self.to_public_dict(),
            "email_sent_at": to_utc_iso(self.email_sent_at),
        }


class EmailLog(Base):
    __tablename__ = "email_logs"
    __table_args__ = (
        CheckConstraint("attempt_no >= 1", name="chk_email_logs_attempt_no"),
        CheckConstraint("status IN ('sent', 'failed')", name="chk_email_logs_status"),
    )

    id: Mapped[int] = mapped_column(BIGINT_TYPE, Identity(), primary_key=True)
    attendance_id: Mapped[int] = mapped_column(
        BIGINT_TYPE, ForeignKey("attendances.id", ondelete="CASCADE"), nullable=False
    )
    attempt_no: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default=text("1")
    )
    status: Mapped[str] = mapped_column(String(10), nullable=False)
    provider_message_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    error_message: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )

    attendance: Mapped["Attendance"] = relationship(back_populates="email_logs")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "attempt_no": self.attempt_no,
            "status": self.status,
            "provider_message_id": self.provider_message_id,
            "error_message": self.error_message,
            "created_at": to_utc_iso(self.created_at),
        }


class LoginAttempt(Base):
    __tablename__ = "login_attempts"

    id: Mapped[int] = mapped_column(BIGINT_TYPE, Identity(), primary_key=True)
    ip_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    attempted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    success: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )


class OtpChallenge(Base):
    __tablename__ = "otp_challenges"
    __table_args__ = (
        CheckConstraint("lang IN ('en', 'ar')", name="chk_otp_challenges_lang"),
        CheckConstraint("attempts BETWEEN 0 AND 3", name="chk_otp_challenges_attempts"),
        CheckConstraint(
            "track IS NULL OR track IN ('LMD', 'ING')",
            name="chk_otp_challenges_track",
        ),
        CheckConstraint(
            "(track IS NULL AND level IS NULL) "
            "OR (track = 'LMD' AND (level IS NULL OR level IN ('L1', 'L2', 'L3', 'M1', 'M2'))) "
            "OR (track = 'ING' AND (level IS NULL OR level = 'Y1'))",
            name="chk_otp_challenges_track_level",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    event: Mapped[str] = mapped_column(String(32), ForeignKey("events.slug"), nullable=False)
    full_name: Mapped[str | None] = mapped_column(String(50))
    registration_number: Mapped[str | None] = mapped_column(String(20))
    speciality: Mapped[str | None] = mapped_column(String(20))
    track: Mapped[str | None] = mapped_column(String(3))
    level: Mapped[str | None] = mapped_column(String(2))
    email: Mapped[str | None] = mapped_column(String(254))
    lang: Mapped[str] = mapped_column(String(2), nullable=False)
    code_hmac: Mapped[str] = mapped_column(String(64), nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    ip_hash: Mapped[str] = mapped_column(String(64), nullable=False)


class RateEvent(Base):
    __tablename__ = "rate_events"
    __table_args__ = (
        CheckConstraint("kind IN ('otp_ip', 'otp_email')", name="chk_rate_events_kind"),
    )

    id: Mapped[int] = mapped_column(BIGINT_TYPE, Identity(), primary_key=True)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    key_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )


class AdminSession(Base):
    __tablename__ = "admin_sessions"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    csrf_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    ip_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AdminAuditLog(Base):
    __tablename__ = "admin_audit_log"

    id: Mapped[int] = mapped_column(BIGINT_TYPE, Identity(), primary_key=True)
    session_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("admin_sessions.id", ondelete="SET NULL")
    )
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    event: Mapped[str | None] = mapped_column(String(32))
    entity_id: Mapped[str | None] = mapped_column(Text)
    detail: Mapped[str | None] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )


class SecurityEvent(Base):
    __tablename__ = "security_events"

    id: Mapped[int] = mapped_column(BIGINT_TYPE, Identity(), primary_key=True)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    ip_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    detail: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
