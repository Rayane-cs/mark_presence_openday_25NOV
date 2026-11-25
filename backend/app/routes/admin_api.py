import csv
from datetime import datetime, timezone
import io

from flask import Blueprint, Response, current_app, jsonify, request
from sqlalchemy import func, or_, select

from app.auth import admin_required
from app.db import get_db
from app.mailer import is_email_configured, retry_failed_emails
from app.models import Attendance, EmailLog
from app.security import json_error
from app.time_utils import to_algiers_str, to_utc_iso
from app.validators import (
    ING_LEVELS,
    LMD_LEVELS,
    SPECIALTY_MAP,
    format_level,
    validate_level,
    validate_track,
)

admin_api_bp = Blueprint("admin_api", __name__)

CANONICAL_SPECIALTIES = ("INFORMATIQUE", "MATH", "PHYS", "CHIM")
CANONICAL_TRACKS = ("LMD", "ING")
CANONICAL_LEVELS = LMD_LEVELS + ING_LEVELS
VALID_EMAIL_STATUSES = frozenset({"pending", "sending", "sent", "failed"})
_SORT_ASC_VALUES = frozenset({"asc", "created_at_asc", "created_at:asc", "created_at"})
_SORT_DESC_VALUES = frozenset({"desc", "created_at_desc", "created_at:desc", "-created_at", ""})


def _escape_like(value: str) -> str:
    return value.replace("!", "!!").replace("%", "!%").replace("_", "!_")


def _parse_iso_utc(raw: str) -> datetime | None:
    try:
        dt = datetime.fromisoformat(raw.strip())
    except ValueError:
        return None
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _parse_attendance_query():
    args = request.args
    errors: dict[str, str] = {}
    filters = []

    q = (args.get("q") or "").strip()[:120]
    if q:
        pattern = f"%{_escape_like(q)}%"
        filters.append(
            or_(
                Attendance.full_name.ilike(pattern, escape="!"),
                Attendance.registration_number.ilike(pattern, escape="!"),
            )
        )

    raw_spec = (args.get("specialty") or "").strip()
    if raw_spec:
        canonical_spec = SPECIALTY_MAP.get(raw_spec.upper())
        if not canonical_spec:
            errors["specialty"] = "Invalid specialty filter."
        else:
            filters.append(Attendance.specialty == canonical_spec)

    raw_track = (args.get("track") or "").strip()
    if raw_track:
        canonical_track, track_err = validate_track(raw_track)
        if track_err or not canonical_track:
            errors["track"] = "Invalid track filter."
        else:
            filters.append(Attendance.track == canonical_track)

    raw_level = (args.get("level") or "").strip()
    if raw_level:
        canonical_level, level_err = validate_level(raw_level)
        if level_err or not canonical_level:
            errors["level"] = "Invalid level filter."
        else:
            filters.append(Attendance.level == canonical_level)

    raw_email_status = (args.get("email_status") or "").strip().lower()
    if raw_email_status:
        if raw_email_status not in VALID_EMAIL_STATUSES:
            errors["email_status"] = "Invalid email_status filter."
        else:
            filters.append(Attendance.email_status == raw_email_status)

    raw_since = (args.get("since") or "").strip()
    if raw_since:
        since_dt = _parse_iso_utc(raw_since)
        if since_dt is None:
            errors["since"] = "Must be a valid ISO 8601 timestamp."
        else:
            filters.append(Attendance.created_at > since_dt)

    raw_sort = (args.get("sort") or "desc").strip().lower()
    if raw_sort in _SORT_ASC_VALUES:
        order_by = (Attendance.created_at.asc(), Attendance.id.asc())
    elif raw_sort in _SORT_DESC_VALUES:
        order_by = (Attendance.created_at.desc(), Attendance.id.desc())
    else:
        errors["sort"] = "Invalid sort value."
        order_by = (Attendance.created_at.desc(), Attendance.id.desc())

    page = 1
    raw_page = args.get("page")
    if raw_page is not None and raw_page != "":
        try:
            page = int(raw_page)
            if page < 1:
                raise ValueError
        except ValueError:
            errors["page"] = "page must be an integer >= 1."

    page_size = 25
    raw_size = args.get("page_size")
    if raw_size is not None and raw_size != "":
        try:
            parsed_size = int(raw_size)
            if parsed_size < 1:
                raise ValueError
            page_size = min(parsed_size, 100)
        except ValueError:
            errors["page_size"] = "page_size must be an integer >= 1."

    return filters, order_by, page, page_size, errors


def _safe_csv_cell(value) -> str:
    if value is None:
        return ""
    text = str(value)
    if text and (
        text[0] in ("=", "+", "-", "@", "\t", "\r")
        or text.lstrip()[:1] in ("=", "+", "-", "@")
    ):
        return "'" + text
    return text


@admin_api_bp.get("/api/admin/attendances")
@admin_required
def list_attendances():
    filters, order_by, page, page_size, errors = _parse_attendance_query()
    if errors:
        return json_error(422, "validation_error", "Invalid query parameters.", fields=errors)

    db = get_db()
    total = int(
        db.scalar(select(func.count(Attendance.id)).where(*filters)) or 0
    )
    latest_dt = db.scalar(select(func.max(Attendance.created_at)).where(*filters))

    rows = db.scalars(
        select(Attendance)
        .where(*filters)
        .order_by(*order_by)
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return (
        jsonify(
            {
                "items": [row.to_dict() for row in rows],
                "total": total,
                "page": page,
                "page_size": page_size,
                "latest_created_at": to_utc_iso(latest_dt),
            }
        ),
        200,
    )


@admin_api_bp.get("/api/admin/stats")
@admin_required
def attendance_stats():
    db = get_db()

    by_specialty = {s: 0 for s in CANONICAL_SPECIALTIES}
    by_track = {t: 0 for t in CANONICAL_TRACKS}
    by_level = {lvl: 0 for lvl in CANONICAL_LEVELS}
    matrix = {s: {lvl: 0 for lvl in CANONICAL_LEVELS} for s in CANONICAL_SPECIALTIES}
    by_specialty_track_level = {
        "INFORMATIQUE": {
            "LMD": {lvl: 0 for lvl in LMD_LEVELS},
            "ING": {lvl: 0 for lvl in ING_LEVELS},
        },
        "MATH": {"LMD": {lvl: 0 for lvl in LMD_LEVELS}},
        "PHYS": {"LMD": {lvl: 0 for lvl in LMD_LEVELS}},
        "CHIM": {"LMD": {lvl: 0 for lvl in LMD_LEVELS}},
    }
    total = 0

    grouped_rows = db.execute(
        select(
            Attendance.specialty,
            Attendance.track,
            Attendance.level,
            func.count(Attendance.id),
        ).group_by(Attendance.specialty, Attendance.track, Attendance.level)
    ).all()
    for spec, trk, lvl, count in grouped_rows:
        cnt = int(count)
        total += cnt
        if spec in by_specialty:
            by_specialty[spec] += cnt
        if trk in by_track:
            by_track[trk] += cnt
        if lvl in by_level:
            by_level[lvl] += cnt
        if spec in matrix and lvl in matrix[spec]:
            matrix[spec][lvl] += cnt
        if (
            spec in by_specialty_track_level
            and trk in by_specialty_track_level[spec]
            and lvl in by_specialty_track_level[spec][trk]
        ):
            by_specialty_track_level[spec][trk][lvl] += cnt

    by_email_status = {status: 0 for status in ("pending", "sending", "sent", "failed")}
    status_rows = db.execute(
        select(Attendance.email_status, func.count(Attendance.id)).group_by(
            Attendance.email_status
        )
    ).all()
    for status, count in status_rows:
        if status in by_email_status:
            by_email_status[status] = int(count)

    latest_dt = db.scalar(select(func.max(Attendance.created_at)))

    return (
        jsonify(
            {
                "total": total,
                "by_specialty": by_specialty,
                "by_track": by_track,
                "by_level": by_level,
                "matrix": matrix,
                "by_specialty_track_level": by_specialty_track_level,
                "by_email_status": by_email_status,
                "latest_created_at": to_utc_iso(latest_dt),
            }
        ),
        200,
    )


@admin_api_bp.get("/api/admin/attendances/<int:attendance_id>")
@admin_required
def get_attendance_detail(attendance_id: int):
    db = get_db()
    attendance = db.get(Attendance, attendance_id)
    if attendance is None:
        return json_error(404, "not_found", "Attendance record not found.")

    logs = db.scalars(
        select(EmailLog)
        .where(EmailLog.attendance_id == attendance_id)
        .order_by(EmailLog.attempt_no.asc(), EmailLog.id.asc())
    ).all()

    return (
        jsonify(
            {
                "attendance": attendance.to_dict(),
                "email_logs": [log.to_dict() for log in logs],
            }
        ),
        200,
    )


@admin_api_bp.get("/api/admin/export.csv")
@admin_required
def export_attendances_csv():
    filters, order_by, _, _, errors = _parse_attendance_query()
    if errors:
        return json_error(422, "validation_error", "Invalid query parameters.", fields=errors)

    db = get_db()
    rows = db.scalars(
        select(Attendance).where(*filters).order_by(*order_by)
    ).all()

    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\r\n")
    writer.writerow(
        [
            "id",
            "full_name",
            "registration_number",
            "specialty",
            "Program",
            "level",
            "level_label",
            "email",
            "email_status",
            "email_sent_at_utc",
            "created_at_utc",
            "created_at_algiers",
        ]
    )
    for row in rows:
        writer.writerow(
            [
                _safe_csv_cell(row.id),
                _safe_csv_cell(row.full_name),
                _safe_csv_cell(row.registration_number),
                _safe_csv_cell(row.specialty),
                _safe_csv_cell(row.track),
                _safe_csv_cell(row.level),
                _safe_csv_cell(format_level(row.track, row.level)),
                _safe_csv_cell(row.email),
                _safe_csv_cell(row.email_status),
                _safe_csv_cell(to_utc_iso(row.email_sent_at) or ""),
                _safe_csv_cell(to_utc_iso(row.created_at) or ""),
                _safe_csv_cell(to_algiers_str(row.created_at)),
            ]
        )

    csv_bytes = buf.getvalue().encode("utf-8-sig")
    return Response(
        csv_bytes,
        status=200,
        mimetype="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="infobrains-attendances.csv"',
        },
    )


@admin_api_bp.post("/api/admin/emails/retry")
@admin_required
def admin_retry_emails():
    limit = 20
    if request.get_data():
        if not request.is_json:
            return json_error(
                415, "unsupported_media_type", "Content-Type must be application/json."
            )
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return json_error(400, "bad_request", "Request body must be a JSON object.")
        unknown = set(data.keys()) - {"limit"}
        if unknown:
            return json_error(
                422,
                "validation_error",
                "Validation failed.",
                fields={str(k): "Unknown field is not allowed." for k in sorted(unknown)},
            )
        if "limit" in data:
            raw_limit = data["limit"]
            if isinstance(raw_limit, bool) or not isinstance(raw_limit, int) or not (1 <= raw_limit <= 100):
                return json_error(
                    422,
                    "validation_error",
                    "Validation failed.",
                    fields={"limit": "limit must be an integer between 1 and 100."},
                )
            limit = raw_limit

    db = get_db()
    counts = retry_failed_emails(limit, db, config=current_app.config, include_pending=True)
    return jsonify({**counts, "configured": is_email_configured(current_app.config)}), 200
