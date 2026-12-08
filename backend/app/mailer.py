from collections.abc import Mapping
from datetime import timedelta
from email.message import EmailMessage
from email.utils import formataddr, make_msgid, parseaddr
import html
import re
import smtplib
import ssl
from typing import Any

from flask import current_app, has_app_context
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.config import load_config
from app.models import Attendance, EmailLog
from app.time_utils import as_utc_datetime, utc_now
from app.validators import format_level

GMAIL_SMTP_HOST = "smtp.gmail.com"
GMAIL_SMTP_PORT = 465
SMTP_TIMEOUT_SECONDS = 8
STUCK_SENDING_MINUTES = 5

_CONTROL_OR_NEWLINE_RE = re.compile(r"[\r\n\x00]+")


def is_email_configured(config: Mapping[str, Any] | None = None) -> bool:
    cfg = _resolve_config(config)
    return all(
        str(cfg.get(key) or "").strip()
        for key in ("GMAIL_USER", "GMAIL_APP_PASSWORD", "MAIL_FROM")
    )


def _resolve_config(config: Mapping[str, Any] | None) -> Mapping[str, Any]:
    if config is not None:
        return config
    if has_app_context():
        return current_app.config
    return load_config()


def _strip_header_newlines(value: str) -> str:
    return _CONTROL_OR_NEWLINE_RE.sub(" ", str(value or "")).strip()


def _has_header_injection(value: str) -> bool:
    return any(ch in value for ch in ("\r", "\n", "\x00"))


def _sanitize_error(exc: Exception, secret: str = "") -> str:
    msg = f"{type(exc).__name__}: {exc}"
    if secret:
        msg = msg.replace(secret, "[REDACTED]")
    msg = _CONTROL_OR_NEWLINE_RE.sub(" ", msg).strip()
    return msg[:500]


def _msgid_domain(mail_from: str, gmail_user: str) -> str:
    _, addr = parseaddr(mail_from)
    candidate = addr or gmail_user
    if "@" in candidate:
        domain = candidate.rsplit("@", 1)[1].strip()
        if domain and not _has_header_injection(domain):
            return domain
    return "infobrains.local"


def build_confirmation_message(
    *,
    full_name: str,
    registration_number: str,
    specialty: str,
    level: str,
    email: str,
    track: str = "LMD",
    config: Mapping[str, Any] | None = None,
) -> tuple[EmailMessage, str]:
    """Build a multipart (plain + responsive HTML) confirmation EmailMessage."""
    cfg = _resolve_config(config)
    raw_email = str(email or "")
    if _has_header_injection(raw_email) or "," in raw_email or ";" in raw_email:
        raise ValueError("Invalid recipient email header.")
    safe_email = raw_email.strip().lower()
    if not safe_email or "@" not in safe_email:
        raise ValueError("Invalid recipient email.")

    mail_from = _strip_header_newlines(str(cfg.get("MAIL_FROM") or cfg.get("GMAIL_USER") or ""))
    if not mail_from:
        raise ValueError("MAIL_FROM is not configured.")

    safe_name = _strip_header_newlines(full_name)
    safe_reg = _strip_header_newlines(str(registration_number or ""))
    safe_spec = _strip_header_newlines(str(specialty or ""))
    safe_track = _strip_header_newlines(str(track or "LMD")) or "LMD"
    safe_level = format_level(safe_track, _strip_header_newlines(str(level or "")))
    event_name = _strip_header_newlines(str(cfg.get("EVENT_NAME") or "InfoBrains Open Day"))
    event_date = _strip_header_newlines(str(cfg.get("EVENT_DATE") or ""))
    event_location = _strip_header_newlines(str(cfg.get("EVENT_LOCATION") or ""))

    message_id = make_msgid(domain=_msgid_domain(mail_from, str(cfg.get("GMAIL_USER") or "")))
    subject = f"Attendance confirmed: {event_name} | InfoBrains"

    text_lines = [
        f"Hello {safe_name},",
        "",
        "Your attendance at the InfoBrains Open Day has been confirmed.",
        "",
        f"Event: {event_name}",
    ]
    if event_date:
        text_lines.append(f"Date: {event_date}")
    if event_location:
        text_lines.append(f"Location: {event_location}")
    text_lines.extend(
        [
            "",
            "Submitted details:",
            f"- Full name: {safe_name}",
            f"- Registration number: {safe_reg}",
            f"- Specialty: {safe_spec}",
            f"- Program: {safe_track}",
            f"- Level: {safe_level}",
            f"- Email: {safe_email}",
            "",
            "InfoBrains Club",
        ]
    )
    plain_body = "\n".join(text_lines)

    esc_name = html.escape(safe_name, quote=True)
    esc_reg = html.escape(safe_reg, quote=True)
    esc_spec = html.escape(safe_spec, quote=True)
    esc_track = html.escape(safe_track, quote=True)
    esc_level = html.escape(safe_level, quote=True)
    esc_email = html.escape(safe_email, quote=True)
    esc_event = html.escape(event_name, quote=True)
    esc_date = html.escape(event_date, quote=True)
    esc_loc = html.escape(event_location, quote=True)

    event_meta_rows = ""
    if esc_date:
        event_meta_rows += (
            f'<tr><td style="padding:4px 0;color:#475569;font-size:14px;">'
            f'<strong>Date:</strong> {esc_date}</td></tr>'
        )
    if esc_loc:
        event_meta_rows += (
            f'<tr><td style="padding:4px 0;color:#475569;font-size:14px;">'
            f'<strong>Location:</strong> {esc_loc}</td></tr>'
        )

    html_body = f"""<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:#0b1628;border-bottom:3px solid #24528a;padding:20px 24px;color:#ffffff;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="width:36px;height:36px;border-radius:8px;background-color:#24528a;border:1px solid #35cafa;text-align:center;vertical-align:middle;font-weight:bold;font-size:14px;color:#ffffff;letter-spacing:0.5px;">IB</td>
                  <td style="padding-left:12px;vertical-align:middle;">
                    <p style="margin:0;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#35cafa;font-weight:bold;">InfoBrains Club</p>
                    <h1 style="margin:4px 0 0 0;font-size:20px;line-height:1.3;color:#ffffff;">Attendance Confirmed</h1>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <p style="margin:0 0 12px 0;font-size:15px;line-height:1.5;color:#0f172a;">Hello <strong>{esc_name}</strong>,</p>
              <p style="margin:0 0 16px 0;font-size:15px;line-height:1.5;color:#475569;">Your presence has been recorded for <strong style="color:#0f172a;">{esc_event}</strong>.</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#eef5fc;border:1px solid #b8d4f1;border-radius:8px;padding:12px 16px;margin-bottom:18px;">
                <tr><td style="padding:4px 0;color:#1d416e;font-size:14px;"><strong>Event:</strong> {esc_event}</td></tr>
                {event_meta_rows}
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;font-size:14px;">
                <tr>
                  <td style="padding:8px 10px;border-bottom:1px solid #cbd5e1;color:#475569;width:40%;">Full Name</td>
                  <td style="padding:8px 10px;border-bottom:1px solid #cbd5e1;color:#0f172a;font-weight:bold;">{esc_name}</td>
                </tr>
                <tr>
                  <td style="padding:8px 10px;border-bottom:1px solid #cbd5e1;color:#475569;">Registration Number</td>
                  <td style="padding:8px 10px;border-bottom:1px solid #cbd5e1;color:#24528a;font-weight:bold;">{esc_reg}</td>
                </tr>
                <tr>
                  <td style="padding:8px 10px;border-bottom:1px solid #cbd5e1;color:#475569;">Specialty</td>
                  <td style="padding:8px 10px;border-bottom:1px solid #cbd5e1;color:#0f172a;">{esc_spec}</td>
                </tr>
                <tr>
                  <td style="padding:8px 10px;border-bottom:1px solid #cbd5e1;color:#475569;">Program</td>
                  <td style="padding:8px 10px;border-bottom:1px solid #cbd5e1;color:#0f172a;">{esc_track}</td>
                </tr>
                <tr>
                  <td style="padding:8px 10px;border-bottom:1px solid #cbd5e1;color:#475569;">Level</td>
                  <td style="padding:8px 10px;border-bottom:1px solid #cbd5e1;color:#0f172a;">{esc_level}</td>
                </tr>
                <tr>
                  <td style="padding:8px 10px;color:#475569;">Email</td>
                  <td style="padding:8px 10px;color:#0f172a;">{esc_email}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;padding:14px 24px;border-top:1px solid #cbd5e1;font-size:12px;color:#475569;">
              InfoBrains Open Day Attendance &bull; Automated confirmation message
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = mail_from
    msg["To"] = formataddr((safe_name, safe_email))
    msg["Message-ID"] = message_id
    msg.set_content(plain_body)
    msg.add_alternative(html_body, subtype="html")
    return msg, message_id


def send_smtp_message(msg: EmailMessage, config: Mapping[str, Any] | None = None) -> None:
    cfg = _resolve_config(config)
    gmail_user = str(cfg.get("GMAIL_USER") or "").strip()
    gmail_app_password = str(cfg.get("GMAIL_APP_PASSWORD") or "").strip()
    if not gmail_user or not gmail_app_password:
        raise ValueError("Gmail SMTP credentials are not configured.")

    ssl_ctx = ssl.create_default_context()
    with smtplib.SMTP_SSL(
        GMAIL_SMTP_HOST,
        GMAIL_SMTP_PORT,
        timeout=SMTP_TIMEOUT_SECONDS,
        context=ssl_ctx,
    ) as server:
        server.login(gmail_user, gmail_app_password)
        server.send_message(msg)


def _next_attempt_no(db: Session, attendance_id: int) -> int:
    prev_max = db.scalar(
        select(func.coalesce(func.max(EmailLog.attempt_no), 0)).where(
            EmailLog.attendance_id == attendance_id
        )
    )
    return int(prev_max or 0) + 1


def _claim_for_sending(db: Session, attendance_id: int) -> bool:
    stmt = (
        update(Attendance)
        .where(
            Attendance.id == attendance_id,
            Attendance.email_status.in_(("pending", "failed")),
            Attendance.email_sent_at.is_(None),
        )
        .values(email_status="sending")
    )
    result = db.execute(stmt)
    db.commit()
    return result.rowcount == 1


def send_attendance_confirmation(
    attendance_id: int,
    db: Session,
    config: Mapping[str, Any] | None = None,
) -> str:
    """Atomically claim an attendance row and send its confirmation email via Gmail SMTP.

    Returns one of: 'sent', 'failed', 'skipped'.
    """
    cfg = _resolve_config(config)
    if not is_email_configured(cfg):
        return "skipped"

    if not _claim_for_sending(db, attendance_id):
        return "skipped"

    attendance = db.get(Attendance, attendance_id)
    if attendance is None:
        return "skipped"

    attempt_no = _next_attempt_no(db, attendance_id)
    secret = str(cfg.get("GMAIL_APP_PASSWORD") or "").strip()

    try:
        msg, message_id = build_confirmation_message(
            full_name=attendance.full_name,
            registration_number=attendance.registration_number,
            specialty=attendance.specialty,
            track=attendance.track,
            level=attendance.level,
            email=attendance.email,
            config=cfg,
        )
        send_smtp_message(msg, config=cfg)
    except Exception as exc:
        sanitized = _sanitize_error(exc, secret=secret)
        if has_app_context():
            current_app.logger.error(
                "Email delivery failed for registration %s (attempt %s): %s",
                attendance.registration_number,
                attempt_no,
                sanitized,
            )
        db.execute(
            update(Attendance)
            .where(Attendance.id == attendance_id)
            .values(email_status="failed")
        )
        db.add(
            EmailLog(
                attendance_id=attendance_id,
                attempt_no=attempt_no,
                status="failed",
                provider_message_id=None,
                error_message=sanitized,
            )
        )
        db.commit()
        return "failed"

    db.execute(
        update(Attendance)
        .where(Attendance.id == attendance_id)
        .values(email_status="sent", email_sent_at=utc_now())
    )
    db.add(
        EmailLog(
            attendance_id=attendance_id,
            attempt_no=attempt_no,
            status="sent",
            provider_message_id=message_id[:255],
            error_message=None,
        )
    )
    db.commit()
    return "sent"


def recover_stuck_sending_emails(db: Session) -> int:
    """Reset rows stuck in 'sending' for >5 minutes back to 'failed' with an audit log."""
    cutoff = utc_now() - timedelta(minutes=STUCK_SENDING_MINUTES)
    candidates = db.scalars(
        select(Attendance).where(
            Attendance.email_status == "sending",
            Attendance.email_sent_at.is_(None),
        )
    ).all()

    recovered = 0
    for row in candidates:
        # ponytail: schema has no sending_started_at column; fall back to latest email log or created_at.
        latest_log_at = db.scalar(
            select(func.max(EmailLog.created_at)).where(EmailLog.attendance_id == row.id)
        )
        effective_time = latest_log_at or row.created_at
        if effective_time is None or as_utc_datetime(effective_time) > cutoff:
            continue

        result = db.execute(
            update(Attendance)
            .where(
                Attendance.id == row.id,
                Attendance.email_status == "sending",
                Attendance.email_sent_at.is_(None),
            )
            .values(email_status="failed")
        )
        if result.rowcount == 1:
            db.add(
                EmailLog(
                    attendance_id=row.id,
                    attempt_no=_next_attempt_no(db, row.id),
                    status="failed",
                    provider_message_id=None,
                    error_message="Previous send attempt timed out in 'sending' state (>5m).",
                )
            )
            db.commit()
            recovered += 1
        else:
            db.rollback()

    return recovered


def retry_failed_emails(
    limit: int,
    db: Session,
    config: Mapping[str, Any] | None = None,
    include_pending: bool = True,
) -> dict[str, int]:
    """Recover stuck 'sending' rows and retry up to `limit` failed/pending emails."""
    cfg = _resolve_config(config)
    recovered = recover_stuck_sending_emails(db)

    if not is_email_configured(cfg):
        return {
            "recovered": recovered,
            "attempted": 0,
            "sent": 0,
            "failed": 0,
            "skipped": 0,
        }

    safe_limit = max(1, int(limit))
    statuses = ("failed", "pending") if include_pending else ("failed",)
    failed_ids = db.scalars(
        select(Attendance.id)
        .where(
            Attendance.email_status.in_(statuses),
            Attendance.email_sent_at.is_(None),
        )
        .order_by(Attendance.created_at.asc())
        .limit(safe_limit)
    ).all()

    counts = {"recovered": recovered, "attempted": len(failed_ids), "sent": 0, "failed": 0, "skipped": 0}
    for attendance_id in failed_ids:
        outcome = send_attendance_confirmation(attendance_id, db, config=cfg)
        counts[outcome] += 1

    return counts
