from flask import Blueprint, jsonify, request
from sqlalchemy.exc import IntegrityError

from app import email_service
from app.db import get_db
from app.models import Attendance
from app.security import json_error
from app.validators import validate_attendance_payload

attendance_bp = Blueprint("attendance", __name__)

# Tight cap for public check-in payloads (~4.5x max valid UTF-8 JSON size)
MAX_ATTENDANCE_BODY_BYTES = 4096


@attendance_bp.post("/api/attendance")
def submit_attendance():
    if request.content_length is not None and request.content_length > MAX_ATTENDANCE_BODY_BYTES:
        return json_error(413, "payload_too_large", "Request body too large.")

    raw_body = request.get_data()
    if len(raw_body) > MAX_ATTENDANCE_BODY_BYTES:
        return json_error(413, "payload_too_large", "Request body too large.")

    if not request.is_json:
        return json_error(415, "unsupported_media_type", "Content-Type must be application/json.")

    data = request.get_json(silent=True)
    if data is None:
        return json_error(400, "bad_request", "Request body must be valid JSON.")

    cleaned, errors = validate_attendance_payload(data)
    if errors:
        return json_error(422, "validation_error", "Validation failed.", fields=errors)

    db = get_db()
    attendance = Attendance(**cleaned)
    db.add(attendance)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return json_error(
            409,
            "duplicate_registration",
            "This registration number is already marked present. No changes were made.",
        )

    db.refresh(attendance)
    email_service.trigger_confirmation_email(attendance, db)
    return jsonify(attendance.to_public_dict()), 201
