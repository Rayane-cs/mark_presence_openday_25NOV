from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

try:
    ALGIERS_TZ = ZoneInfo("Africa/Algiers")
except ZoneInfoNotFoundError:
    # Algeria observes UTC+1 year-round with no DST.
    ALGIERS_TZ = timezone(timedelta(hours=1), "Africa/Algiers")


def utc_now() -> datetime:
    """Return current timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)


def as_utc_datetime(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def to_utc_iso(dt: datetime | None) -> str | None:
    """Serialize a naive-UTC or aware datetime as an ISO 8601 UTC string."""
    if dt is None:
        return None
    return as_utc_datetime(dt).isoformat().replace("+00:00", "Z")


def to_algiers_str(dt: datetime | None) -> str:
    """Format a naive-UTC or aware datetime in Africa/Algiers local time."""
    if dt is None:
        return ""
    aware = dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
    return aware.astimezone(ALGIERS_TZ).strftime("%Y-%m-%d %H:%M:%S")
