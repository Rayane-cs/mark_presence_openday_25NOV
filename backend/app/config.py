import os


def _parse_int(value: str | None, default: int) -> int:
    try:
        parsed = int(value) if value not in (None, "") else default
        return parsed if parsed > 0 else default
    except ValueError:
        return default


def parse_origins(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [
        origin.strip().rstrip("/")
        for origin in raw.split(",")
        if origin.strip() and origin.strip() != "*"
    ]


def load_config() -> dict:
    return {
        "DATABASE_URL": os.environ.get("DATABASE_URL", "").strip(),
        "SECRET_KEY": os.environ.get("SECRET_KEY", ""),
        "OTP_HMAC_SECRET": os.environ.get("OTP_HMAC_SECRET", ""),
        "ADMIN_PASSWORD_HASH": os.environ.get("ADMIN_PASSWORD_HASH", ""),
        "GMAIL_USER": os.environ.get("GMAIL_USER", "").strip(),
        "GMAIL_APP_PASSWORD": os.environ.get("GMAIL_APP_PASSWORD", "").strip(),
        "MAIL_FROM": os.environ.get("MAIL_FROM", "").strip(),
        "EVENT_NAME": os.environ.get("EVENT_NAME", "InfoBrains Open Day"),
        "EVENT_DATE": os.environ.get("EVENT_DATE", "2026-12-09"),
        "EVENT_LOCATION": os.environ.get("EVENT_LOCATION", ""),
        "FRONTEND_ORIGINS": parse_origins(os.environ.get("FRONTEND_ORIGIN")),
        "FLASK_ENV": os.environ.get("FLASK_ENV", "production"),
        "SESSION_HOURS": _parse_int(os.environ.get("SESSION_HOURS"), 8),
        "MAX_CONTENT_LENGTH": _parse_int(os.environ.get("MAX_CONTENT_LENGTH"), 4608),
        "OTP_IP_MAX": _parse_int(os.environ.get("OTP_IP_MAX"), 3),
        "OTP_IP_WINDOW_SEC": _parse_int(os.environ.get("OTP_IP_WINDOW_SEC"), 600),
        "OTP_EMAIL_COOLDOWN_SEC": _parse_int(
            os.environ.get("OTP_EMAIL_COOLDOWN_SEC"), 60
        ),
        "OTP_EMAIL_MAX_PER_HOUR": _parse_int(
            os.environ.get("OTP_EMAIL_MAX_PER_HOUR"), 2
        ),
        "OTP_TTL_SEC": _parse_int(os.environ.get("OTP_TTL_SEC"), 180),
        "OTP_MAX_ATTEMPTS": _parse_int(os.environ.get("OTP_MAX_ATTEMPTS"), 3),
        "MIN_FILL_SEC": _parse_int(os.environ.get("MIN_FILL_SEC"), 3),
    }
