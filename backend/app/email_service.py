from flask import current_app
from sqlalchemy.orm import Session


def is_email_configured(config: dict) -> bool:
    return all(
        (config.get(key) or "").strip()
        for key in ("GMAIL_USER", "GMAIL_APP_PASSWORD", "MAIL_FROM")
    )


def trigger_confirmation_email(attendance, db: Session) -> None:
    """Post-commit confirmation email hook (Gmail SMTP sending added in next task)."""
    if not is_email_configured(current_app.config):
        current_app.logger.warning(
            "Gmail SMTP not configured (missing GMAIL_USER, GMAIL_APP_PASSWORD, or MAIL_FROM); "
            "skipping confirmation email for registration %s (email_status='pending').",
            attendance.registration_number,
        )
        return None
    return None
