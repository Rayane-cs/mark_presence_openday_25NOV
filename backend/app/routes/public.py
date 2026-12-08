import time

from flask import Blueprint, current_app, jsonify
from itsdangerous import URLSafeTimedSerializer
from sqlalchemy import select

from app.db import get_db
from app.models import Event

public_bp = Blueprint("public", __name__)
FORM_TOKEN_SALT = "public-form-token"


@public_bp.get("/api/public/config")
def public_config():
    secret_key = str(current_app.config.get("SECRET_KEY") or "")
    if not secret_key:
        return jsonify({"code": "service_unavailable"}), 503

    events = get_db().scalars(select(Event).order_by(Event.slug)).all()
    form_token = URLSafeTimedSerializer(secret_key, salt=FORM_TOKEN_SALT).dumps(
        {"issued_at": time.time()}
    )
    return jsonify(
        {
            "events": [
                {"slug": event.slug, "name": event.name, "active": event.is_active}
                for event in events
            ],
            "form_token": form_token,
        }
    )
