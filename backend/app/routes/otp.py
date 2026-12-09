from datetime import timedelta
import hashlib
import hmac
import math
import secrets
import smtplib
import uuid

from flask import Blueprint, current_app, g, jsonify
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from sqlalchemy import delete, func, or_, select, text, update
from sqlalchemy.exc import IntegrityError

from app.auth import get_client_ip, hash_ip
from app.db import get_db
from app.models import Attendance, Event, OtpChallenge, RateEvent, SecurityEvent
from app.otp_mailer import build_otp_message, send_otp_message
from app.routes.public import FORM_TOKEN_SALT
from app.time_utils import as_utc_datetime, utc_now
from app.validators import validate_otp_request

otp_bp = Blueprint("otp", __name__)
OTP_RESEND_FIELDS = frozenset({"challenge_id"})
OTP_VERIFY_FIELDS = frozenset({"challenge_id", "code"})
ZERO_HMAC = "0" * 64


def _error(code: str, status: int = 400, fields: dict | None = None):
    payload = {"code": code}
    if fields is not None:
        payload["fields"] = fields
    return jsonify(payload), status


def _config_secret(name: str) -> str:
    return str(current_app.config.get(name) or "")


def _max_attempts() -> int:
    return min(3, int(current_app.config.get("OTP_MAX_ATTEMPTS", 3)))


def _otp_digest(challenge_id: uuid.UUID, email: str, code: str, secret: str) -> str:
    message = f"{challenge_id}:{email}:{code}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


def _form_token_age(token: object, secret: str, now) -> float | None:
    if not isinstance(token, str) or not token:
        return None
    serializer = URLSafeTimedSerializer(secret, salt=FORM_TOKEN_SALT)
    try:
        payload = serializer.loads(token, max_age=7200)
    except (BadSignature, SignatureExpired):
        return None
    issued_at = payload.get("issued_at") if isinstance(payload, dict) else None
    if isinstance(issued_at, bool) or not isinstance(issued_at, (int, float)):
        return None
    if isinstance(issued_at, int) and abs(issued_at) > 10**12:
        return None
    if not math.isfinite(float(issued_at)):
        return None
    age = now.timestamp() - issued_at
    return age if 0 <= age <= 7200 else None


def _record_security_event(db, kind: str, ip_hash: str) -> None:
    db.add(SecurityEvent(kind=kind, ip_hash=ip_hash, detail=kind))
    db.commit()


def _fake_success():
    return jsonify(
        {
            "challenge_id": str(uuid.uuid4()),
            "expires_in": int(current_app.config.get("OTP_TTL_SEC", 180)),
            "resend_after": int(current_app.config.get("OTP_EMAIL_COOLDOWN_SEC", 60)),
        }
    )


def _active_event(db, slug: str) -> Event | None:
    return db.scalar(
        select(Event).where(Event.slug == slug).with_for_update().execution_options(populate_existing=True)
    )


def _advisory_lock_id(key: str) -> int:
    digest = hashlib.sha256(key.encode("utf-8")).digest()[:8]
    return int.from_bytes(digest, byteorder="big", signed=True)


def _check_send_rates(db, ip_hash: str, email_hash: str, now) -> bool:
    ip_lock = _advisory_lock_id(f"otp_ip:{ip_hash}")
    email_lock = _advisory_lock_id(f"otp_email:{email_hash}")
    if db.get_bind().dialect.name == "postgresql":
        for lock_id in sorted({ip_lock, email_lock}):
            db.execute(text("SELECT pg_advisory_xact_lock(:lock_id)"), {"lock_id": lock_id})

    ip_cutoff = now - timedelta(seconds=int(current_app.config.get("OTP_IP_WINDOW_SEC", 600)))
    email_hour_cutoff = now - timedelta(hours=1)
    email_cooldown_cutoff = now - timedelta(
        seconds=int(current_app.config.get("OTP_EMAIL_COOLDOWN_SEC", 60))
    )
    ip_count = db.scalar(
        select(func.count(RateEvent.id)).where(
            RateEvent.kind == "otp_ip",
            RateEvent.key_hash == ip_hash,
            RateEvent.created_at >= ip_cutoff,
        )
    )
    email_count = db.scalar(
        select(func.count(RateEvent.id)).where(
            RateEvent.kind == "otp_email",
            RateEvent.key_hash == email_hash,
            RateEvent.created_at >= email_hour_cutoff,
        )
    )
    cooldown_count = db.scalar(
        select(func.count(RateEvent.id)).where(
            RateEvent.kind == "otp_email",
            RateEvent.key_hash == email_hash,
            RateEvent.created_at >= email_cooldown_cutoff,
        )
    )
    return (
        int(ip_count or 0) < int(current_app.config.get("OTP_IP_MAX", 3))
        and int(email_count or 0) < int(current_app.config.get("OTP_EMAIL_MAX_PER_HOUR", 2))
        and int(cooldown_count or 0) == 0
    )


def _record_send_rates(db, ip_hash: str, email_hash: str, now) -> None:
    db.add_all(
        [
            RateEvent(kind="otp_ip", key_hash=ip_hash, created_at=now),
            RateEvent(kind="otp_email", key_hash=email_hash, created_at=now),
        ]
    )


def _discard_challenge(db, challenge_id: uuid.UUID) -> None:
    db.execute(delete(OtpChallenge).where(OtpChallenge.id == challenge_id))
    db.commit()


def _deliver_code(db, challenge: OtpChallenge, code: str) -> bool:
    try:
        message = build_otp_message(
            challenge.email or "",
            code,
            challenge.lang,
            current_app.config,
        )
        send_otp_message(message, current_app.config)
    except (OSError, smtplib.SMTPException, ValueError):
        current_app.logger.warning("OTP email delivery failed.")
        _discard_challenge(db, challenge.id)
        return False
    return True


def _event_slugs(db) -> list[str]:
    return list(db.scalars(select(Event.slug)).all())


@otp_bp.post("/api/attendance")
def create_attendance():
    data = g.request_json
    secret_key = _config_secret("SECRET_KEY")
    if not secret_key:
        return _error("registration_unavailable", 503)

    db = get_db()
    ip_hash = hash_ip(get_client_ip(), secret_key)
    now = utc_now()

    if isinstance(data, dict) and data.get("hp"):
        _record_security_event(db, "honeypot_hit", ip_hash)
        return jsonify({"ok": True})

    token_age = _form_token_age(data.get("form_token") if isinstance(data, dict) else None, secret_key, now)
    if token_age is None:
        return _error("invalid_request")
    if token_age < int(current_app.config.get("MIN_FILL_SEC", 3)):
        _record_security_event(db, "too_fast", ip_hash)
        return jsonify({"ok": True})

    cleaned, errors = validate_otp_request(data, _event_slugs(db))
    if errors:
        if "_body" in errors:
            return _error("invalid_request")
        return _error("validation_error", 422, errors)

    event = _active_event(db, cleaned["event"])
    if event is None or not event.is_active:
        db.rollback()
        return _error("event_closed", 403)

    duplicate = db.scalar(
        select(Attendance.id).where(
            Attendance.event == cleaned["event"],
            or_(
                Attendance.registration_number == cleaned["registration_number"],
                Attendance.email == cleaned["email"],
            ),
        )
    )
    if duplicate is not None:
        db.rollback()
        return _error("already_registered", 409)

    email_hash = hash_ip(cleaned["email"], secret_key)
    if not _check_send_rates(db, ip_hash, email_hash, now):
        db.rollback()
        _record_security_event(db, "rate_limited", ip_hash)
        return _error("rate_limited", 429)

    attendance = Attendance(
        event=cleaned["event"],
        full_name=cleaned["full_name"],
        registration_number=cleaned["registration_number"],
        specialty=cleaned["speciality"],
        track=cleaned["track"],
        level=cleaned["level"],
        email=cleaned["email"],
        email_status="pending",
        lang=cleaned["lang"],
    )
    try:
        with db.begin_nested():
            db.add(attendance)
            db.flush()
    except IntegrityError:
        db.rollback()
        return _error("already_registered", 409)

    _record_send_rates(db, ip_hash, email_hash, now)
    db.commit()
    return jsonify({"full_name": attendance.full_name, "event": event.slug})


@otp_bp.post("/api/otp/request")
def request_otp():
    data = g.request_json
    secret_key = _config_secret("SECRET_KEY")
    otp_secret = _config_secret("OTP_HMAC_SECRET")
    if not secret_key or not otp_secret:
        return _error("otp_unavailable", 503)

    db = get_db()
    ip_hash = hash_ip(get_client_ip(), secret_key)
    now = utc_now()

    if isinstance(data, dict) and data.get("hp"):
        _record_security_event(db, "honeypot_hit", ip_hash)
        return _fake_success()

    token_age = _form_token_age(data.get("form_token") if isinstance(data, dict) else None, secret_key, now)
    if token_age is None:
        return _error("invalid_request")
    if token_age < int(current_app.config.get("MIN_FILL_SEC", 3)):
        _record_security_event(db, "too_fast", ip_hash)
        return _fake_success()

    cleaned, errors = validate_otp_request(data, _event_slugs(db))
    if errors:
        if "_body" in errors:
            return _error("invalid_request")
        return _error("validation_error", 422, errors)

    event = _active_event(db, cleaned["event"])
    if event is None or not event.is_active:
        db.rollback()
        return _error("event_closed", 403)

    email_hash = hash_ip(cleaned["email"], otp_secret)
    if not _check_send_rates(db, ip_hash, email_hash, now):
        db.rollback()
        _record_security_event(db, "rate_limited", ip_hash)
        return _error("rate_limited", 429)

    duplicate = db.scalar(
        select(Attendance.id).where(
            Attendance.event == cleaned["event"],
            or_(
                Attendance.registration_number == cleaned["registration_number"],
                Attendance.email == cleaned["email"],
            ),
        )
    )
    if duplicate is not None:
        db.rollback()
        return _error("already_registered", 409)

    challenge_id = uuid.uuid4()
    code = f"{secrets.randbelow(10**8):08d}"
    challenge = OtpChallenge(
        id=challenge_id,
        event=cleaned["event"],
        full_name=cleaned["full_name"],
        registration_number=cleaned["registration_number"],
        speciality=cleaned["speciality"],
        track=cleaned["track"],
        level=cleaned["level"],
        email=cleaned["email"],
        lang=cleaned["lang"],
        code_hmac=_otp_digest(challenge_id, cleaned["email"], code, otp_secret),
        attempts=0,
        expires_at=now + timedelta(seconds=int(current_app.config.get("OTP_TTL_SEC", 180))),
        created_at=now,
        ip_hash=ip_hash,
    )
    db.execute(
        update(OtpChallenge)
        .where(
            OtpChallenge.event == cleaned["event"],
            OtpChallenge.email == cleaned["email"],
            OtpChallenge.consumed_at.is_(None),
        )
        .values(
            consumed_at=now,
            full_name=None,
            registration_number=None,
            speciality=None,
            track=None,
            level=None,
            email=None,
            code_hmac=ZERO_HMAC,
        )
    )
    _record_send_rates(db, ip_hash, email_hash, now)
    db.add(challenge)
    db.commit()

    if not _deliver_code(db, challenge, code):
        return _error("mail_unavailable", 503)
    return jsonify(
        {
            "challenge_id": str(challenge_id),
            "expires_in": int(current_app.config.get("OTP_TTL_SEC", 180)),
            "resend_after": int(current_app.config.get("OTP_EMAIL_COOLDOWN_SEC", 60)),
        }
    )


@otp_bp.post("/api/otp/resend")
def resend_otp():
    data = g.request_json
    if not isinstance(data, dict) or set(data) != OTP_RESEND_FIELDS:
        return _error("invalid_request")
    challenge_id = _parse_challenge_id(data["challenge_id"])
    if challenge_id is None:
        return _error("invalid_request")

    secret_key = _config_secret("SECRET_KEY")
    otp_secret = _config_secret("OTP_HMAC_SECRET")
    if not secret_key or not otp_secret:
        return _error("otp_unavailable", 503)
    db = get_db()
    now = utc_now()
    ip_hash = hash_ip(get_client_ip(), secret_key)
    challenge = db.scalar(
        select(OtpChallenge)
        .where(OtpChallenge.id == challenge_id, OtpChallenge.consumed_at.is_(None))
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if challenge is None or challenge.email is None:
        db.rollback()
        return _error("invalid_challenge")
    if as_utc_datetime(challenge.expires_at) <= now or challenge.attempts >= _max_attempts():
        db.rollback()
        return _error("challenge_expired")

    event = _active_event(db, challenge.event)
    if event is None or not event.is_active:
        db.rollback()
        return _error("event_closed", 403)

    email_hash = hash_ip(challenge.email, otp_secret)
    if not _check_send_rates(db, ip_hash, email_hash, now):
        db.rollback()
        _record_security_event(db, "rate_limited", ip_hash)
        return _error("rate_limited", 429)

    code = f"{secrets.randbelow(10**8):08d}"
    challenge.code_hmac = _otp_digest(challenge.id, challenge.email, code, otp_secret)
    challenge.attempts = 0
    challenge.created_at = now
    challenge.expires_at = now + timedelta(seconds=int(current_app.config.get("OTP_TTL_SEC", 180)))
    _record_send_rates(db, ip_hash, email_hash, now)
    db.commit()

    if not _deliver_code(db, challenge, code):
        return _error("mail_unavailable", 503)
    return jsonify(
        {
            "challenge_id": str(challenge.id),
            "expires_in": int(current_app.config.get("OTP_TTL_SEC", 180)),
            "resend_after": int(current_app.config.get("OTP_EMAIL_COOLDOWN_SEC", 60)),
        }
    )


def _parse_challenge_id(value: object) -> uuid.UUID | None:
    if not isinstance(value, str):
        return None
    try:
        return uuid.UUID(value)
    except ValueError:
        return None


def _clear_challenge(challenge: OtpChallenge, now) -> None:
    challenge.consumed_at = now
    challenge.full_name = None
    challenge.registration_number = None
    challenge.speciality = None
    challenge.track = None
    challenge.level = None
    challenge.email = None
    challenge.code_hmac = ZERO_HMAC


@otp_bp.post("/api/otp/verify")
def verify_otp():
    data = g.request_json
    if not isinstance(data, dict) or set(data) != OTP_VERIFY_FIELDS:
        return _error("invalid_request")
    challenge_id = _parse_challenge_id(data["challenge_id"])
    code = data["code"]
    if challenge_id is None or not isinstance(code, str) or not code.isascii() or not code.isdigit() or len(code) != 8:
        return _error("invalid_request")

    otp_secret = _config_secret("OTP_HMAC_SECRET")
    if not otp_secret:
        return _error("otp_unavailable", 503)

    db = get_db()
    now = utc_now()
    challenge = db.scalar(
        select(OtpChallenge)
        .where(OtpChallenge.id == challenge_id, OtpChallenge.consumed_at.is_(None))
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if challenge is None or challenge.email is None:
        db.rollback()
        return _error("invalid_challenge")
    if as_utc_datetime(challenge.expires_at) <= now or challenge.attempts >= _max_attempts():
        db.rollback()
        return _error("challenge_expired")

    event = _active_event(db, challenge.event)
    if event is None or not event.is_active:
        db.rollback()
        return _error("event_closed", 403)

    attempt = db.execute(
        update(OtpChallenge)
        .where(
            OtpChallenge.id == challenge_id,
            OtpChallenge.consumed_at.is_(None),
            OtpChallenge.expires_at > now,
            OtpChallenge.attempts < _max_attempts(),
        )
        .values(attempts=OtpChallenge.attempts + 1)
        .returning(OtpChallenge.id)
        .execution_options(synchronize_session=False)
    ).scalar_one_or_none()
    if attempt is None:
        db.rollback()
        return _error("invalid_code")

    expected = _otp_digest(challenge.id, challenge.email, code, otp_secret)
    if not hmac.compare_digest(challenge.code_hmac, expected):
        db.add(SecurityEvent(kind="otp_failure", ip_hash=challenge.ip_hash, detail="otp_failure"))
        db.commit()
        return _error("invalid_code")

    full_name = challenge.full_name or ""
    event_slug = challenge.event
    attendance = Attendance(
        event=event_slug,
        full_name=full_name,
        registration_number=challenge.registration_number or "",
        specialty=challenge.speciality or "",
        track=challenge.track or "LMD",
        level=challenge.level,
        email=challenge.email,
        email_status="sent",
        email_sent_at=challenge.created_at,
        email_verified_at=now,
        lang=challenge.lang,
        status="valid",
    )
    try:
        with db.begin_nested():
            db.add(attendance)
            db.flush()
    except IntegrityError:
        _clear_challenge(challenge, now)
        db.commit()
        return _error("already_registered", 409)

    _clear_challenge(challenge, now)
    db.commit()
    return jsonify({"full_name": full_name, "event": event_slug})
