from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.mysql import BIGINT, INTEGER
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.time_utils import to_utc_iso

UNSIGNED_BIGINT = BIGINT(unsigned=True).with_variant(Integer, "sqlite")
UNSIGNED_INT = INTEGER(unsigned=True).with_variant(Integer, "sqlite")


class Attendance(Base):
    __tablename__ = "attendances"
    __table_args__ = (
        UniqueConstraint("registration_number", name="uq_registration"),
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
    )

    id: Mapped[int] = mapped_column(UNSIGNED_BIGINT, primary_key=True, autoincrement=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    registration_number: Mapped[str] = mapped_column(String(30), nullable=False)
    specialty: Mapped[str] = mapped_column(String(20), nullable=False)
    track: Mapped[str] = mapped_column(
        String(3), nullable=False, default="LMD", server_default=text("'LMD'")
    )
    level: Mapped[str] = mapped_column(String(2), nullable=False)
    email: Mapped[str] = mapped_column(String(254), nullable=False)
    email_status: Mapped[str] = mapped_column(
        String(10), nullable=False, default="pending", server_default=text("'pending'")
    )
    email_sent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=text("CURRENT_TIMESTAMP")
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
            "created_at": to_utc_iso(self.created_at),
            "email_status": self.email_status,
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

    id: Mapped[int] = mapped_column(UNSIGNED_BIGINT, primary_key=True, autoincrement=True)
    attendance_id: Mapped[int] = mapped_column(
        UNSIGNED_BIGINT, ForeignKey("attendances.id", ondelete="CASCADE"), nullable=False
    )
    attempt_no: Mapped[int] = mapped_column(
        UNSIGNED_INT, nullable=False, default=1, server_default=text("1")
    )
    status: Mapped[str] = mapped_column(String(10), nullable=False)
    provider_message_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    error_message: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=text("CURRENT_TIMESTAMP")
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

    id: Mapped[int] = mapped_column(UNSIGNED_BIGINT, primary_key=True, autoincrement=True)
    ip_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    attempted_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    success: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("0")
    )
