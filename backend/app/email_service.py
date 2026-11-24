from flask import current_app
from sqlalchemy.orm import Session

from app.mailer import is_email_configured, send_attendance_confirmation


def trigger_confirmation_email(attendance, db: Session) -> None:
    """Post-commit confirmation email hook via Gmail SMTP."""
    if not is_email_configured(current_app.config):
        current_app.logger.warning(
            "Gmail SMTP not configured (missing GMAIL_USER, GMAIL_APP_PASSWORD, or MAIL_FROM); "
            "skipping confirmation email for registration %s (email_status='pending').",
            attendance.registration_number,
        )
        return None

    send_attendance_confirmation(attendance.id, db, config=current_app.config)
    db.refresh(attendance)
    return None
