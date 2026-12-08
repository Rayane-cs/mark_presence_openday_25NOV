from flask import Blueprint, g, jsonify
from sqlalchemy.exc import IntegrityError

from app import email_service
from app.db import get_db
from app.models import Attendance
from app.security import json_error
from app.validators import validate_attendance_payload

attendance_bp = Blueprint("attendance", __name__)

@attendance_bp.post("/api/attendance")
def submit_attendance():
    data = g.request_json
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
            "already_registered",
            "This registration is already recorded. No changes were made.",
        )

    db.refresh(attendance)
    email_service.trigger_confirmation_email(attendance, db)
    return jsonify(attendance.to_public_dict()), 201
