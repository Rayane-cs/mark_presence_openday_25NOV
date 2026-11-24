import os


def _parse_int(value: str | None, default: int) -> int:
    try:
        return int(value) if value not in (None, "") else default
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
        "DB_SSL_CA": os.environ.get("DB_SSL_CA", "").strip(),
        "DB_SSL_MODE": os.environ.get("DB_SSL_MODE", "").strip().lower(),
        "DB_CONNECT_TIMEOUT": _parse_int(os.environ.get("DB_CONNECT_TIMEOUT"), 5),
        "DB_READ_TIMEOUT": _parse_int(os.environ.get("DB_READ_TIMEOUT"), 10),
        "DB_WRITE_TIMEOUT": _parse_int(os.environ.get("DB_WRITE_TIMEOUT"), 10),
        "SECRET_KEY": os.environ.get("SECRET_KEY", ""),
        "ADMIN_PASSWORD_HASH": os.environ.get("ADMIN_PASSWORD_HASH", ""),
        "GMAIL_USER": os.environ.get("GMAIL_USER", "").strip(),
        "GMAIL_APP_PASSWORD": os.environ.get("GMAIL_APP_PASSWORD", "").strip(),
        "MAIL_FROM": os.environ.get("MAIL_FROM", "").strip(),
        "EVENT_NAME": os.environ.get("EVENT_NAME", "InfoBrains Open Day"),
        "EVENT_DATE": os.environ.get("EVENT_DATE", ""),
        "EVENT_LOCATION": os.environ.get("EVENT_LOCATION", ""),
        "FRONTEND_ORIGINS": parse_origins(os.environ.get("FRONTEND_ORIGIN")),
        "FLASK_ENV": os.environ.get("FLASK_ENV", "production"),
        "SESSION_HOURS": _parse_int(os.environ.get("SESSION_HOURS"), 12),
        "MAX_CONTENT_LENGTH": _parse_int(os.environ.get("MAX_CONTENT_LENGTH"), 16 * 1024),
    }
