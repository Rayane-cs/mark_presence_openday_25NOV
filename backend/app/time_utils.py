from datetime import datetime, timezone


def utc_now() -> datetime:
    """Return current UTC datetime (naive, matching MySQL DATETIME storage)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_utc_iso(dt: datetime | None) -> str | None:
    """Serialize a naive-UTC or aware datetime as an ISO 8601 UTC string."""
    if dt is None:
        return None
    aware = dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
    return aware.isoformat().replace("+00:00", "Z")
