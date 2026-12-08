import re
import unicodedata
from collections.abc import Collection

ALLOWED_ATTENDANCE_FIELDS = frozenset(
    {"full_name", "registration_number", "specialty", "track", "level", "email"}
)

SPECIALTY_MAP = {
    "INFORMATIQUE": "INFORMATIQUE",
    "CS": "INFORMATIQUE",
    "MATH": "MATH",
    "PHYS": "PHYS",
    "CHIM": "CHIM",
    "CHIMIC": "CHIM",
}

TRACK_MAP = {
    "LMD": "LMD",
    "ING": "ING",
    "INGENIEUR": "ING",
    "INGÉNIEUR": "ING",
    "ENGINEERING": "ING",
}
VALID_TRACKS = frozenset({"LMD", "ING"})

LMD_LEVELS = ("L1", "L2", "L3", "M1", "M2")
ING_LEVELS = ("Y1", "Y2", "Y3")
TRACK_LEVELS = {
    "LMD": frozenset(LMD_LEVELS),
    "ING": frozenset(ING_LEVELS),
}
LEVEL_MAP = {
    "L1": "L1",
    "L2": "L2",
    "L3": "L3",
    "M1": "M1",
    "M2": "M2",
    "Y1": "Y1",
    "Y2": "Y2",
    "Y3": "Y3",
    "1ST YEAR": "Y1",
    "2ND YEAR": "Y2",
    "3RD YEAR": "Y3",
}
LEVEL_LABELS = {
    "L1": "L1",
    "L2": "L2",
    "L3": "L3",
    "M1": "M1",
    "M2": "M2",
    "Y1": "1st year",
    "Y2": "2nd year",
    "Y3": "3rd year",
}
VALID_LEVELS = frozenset(LEVEL_MAP.values())

_REG_RE = re.compile(r"^[A-Z0-9/-]{4,30}$")
_EMAIL_LOCAL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?$")
_EMAIL_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
_OTP_EMAIL_RE = re.compile(r"(?=.{6,30}@)[a-z0-9]+(?:\.[a-z0-9]+)*@gmail\.com")
OTP_EVENT_SLUGS = frozenset({"game_jam", "huawei_ict"})
OTP_REQUEST_FIELDS = frozenset(
    {
        "full_name",
        "registration_number",
        "email",
        "event",
        "speciality",
        "track",
        "level",
        "lang",
        "form_token",
        "hp",
    }
)


def _has_control_chars(value: str) -> bool:
    return any(unicodedata.category(ch).startswith("C") for ch in value)


def validate_full_name(value) -> tuple[str | None, str | None]:
    if not isinstance(value, str):
        return None, "Full name must be a string."
    if _has_control_chars(value):
        return None, "Full name contains invalid characters."

    normalized = unicodedata.normalize("NFC", value).replace("\u2019", "'")
    normalized = re.sub(r" {2,}", " ", normalized.strip(" "))

    if not (2 <= len(normalized) <= 120):
        return None, "Full name must be between 2 and 120 characters."

    letter_count = 0
    for ch in normalized:
        if unicodedata.category(ch).startswith("L"):
            letter_count += 1
        elif ch not in (" ", "-", "'"):
            return None, "Full name may only contain letters, spaces, hyphens, and apostrophes."

    if letter_count < 2:
        return None, "Full name must contain at least 2 letters."

    return normalized, None


def validate_registration_number(value) -> tuple[str | None, str | None]:
    if not isinstance(value, str):
        return None, "Registration number must be a string."
    if _has_control_chars(value):
        return None, "Registration number contains invalid characters."

    normalized = value.strip(" ").replace(" ", "").upper()
    if not _REG_RE.fullmatch(normalized) or not any(ch.isalnum() for ch in normalized):
        return None, "Registration number must be 4-30 characters using A-Z, 0-9, / or -."

    return normalized, None


def validate_email(value) -> tuple[str | None, str | None]:
    if not isinstance(value, str):
        return None, "Email must be a string."
    if _has_control_chars(value):
        return None, "Email contains invalid characters."

    normalized = value.strip(" ").lower()
    if not normalized or len(normalized) > 254 or any(ch.isspace() for ch in normalized):
        return None, "Must be a valid email address up to 254 characters."

    if normalized.count("@") != 1 or ".." in normalized:
        return None, "Must be a valid email address."

    local, domain = normalized.split("@")
    if not (1 <= len(local) <= 64) or not (3 <= len(domain) <= 253):
        return None, "Must be a valid email address."

    if not _EMAIL_LOCAL_RE.fullmatch(local):
        return None, "Must be a valid email address."

    labels = domain.split(".")
    if len(labels) < 2 or not all(_EMAIL_LABEL_RE.fullmatch(label) for label in labels):
        return None, "Must be a valid email address."

    tld = labels[-1]
    if len(tld) < 2 or not any(ch.isalpha() for ch in tld):
        return None, "Must be a valid email address."

    return normalized, None


def validate_specialty(value) -> tuple[str | None, str | None]:
    if not isinstance(value, str) or _has_control_chars(value):
        return None, "Specialty must be one of: INFORMATIQUE, MATH, PHYS, CHIM."
    canonical = SPECIALTY_MAP.get(value.strip(" ").upper())
    if not canonical:
        return None, "Specialty must be one of: INFORMATIQUE, MATH, PHYS, CHIM."
    return canonical, None


def format_level(track: str | None, level: str | None) -> str:
    raw = (level or "").strip()
    return LEVEL_LABELS.get(raw.upper(), raw)


def validate_track(value) -> tuple[str | None, str | None]:
    if not isinstance(value, str) or _has_control_chars(value):
        return None, "Program track must be one of: LMD, ING."
    canonical = TRACK_MAP.get(value.strip(" ").upper())
    if not canonical:
        return None, "Program track must be one of: LMD, ING."
    return canonical, None


def validate_level(value, track: str | None = None) -> tuple[str | None, str | None]:
    if not isinstance(value, str) or _has_control_chars(value):
        return None, "Level must be a valid academic level."
    normalized = re.sub(r" {2,}", " ", value.strip(" ").upper())
    canonical = LEVEL_MAP.get(normalized)
    if not canonical:
        if track == "ING":
            return None, "ING level must be one of: Y1, Y2, Y3 (1st year, 2nd year, 3rd year)."
        if track == "LMD":
            return None, "LMD level must be one of: L1, L2, L3, M1, M2."
        return None, "Level must be one of: L1, L2, L3, M1, M2, Y1, Y2, Y3."
    if track in TRACK_LEVELS and canonical not in TRACK_LEVELS[track]:
        if track == "ING":
            return None, "ING level must be one of: Y1, Y2, Y3 (1st year, 2nd year, 3rd year)."
        return None, "LMD level must be one of: L1, L2, L3, M1, M2."
    return canonical, None


_FIELD_VALIDATORS = (
    ("full_name", validate_full_name),
    ("registration_number", validate_registration_number),
    ("specialty", validate_specialty),
    ("email", validate_email),
)


def validate_attendance_payload(data) -> tuple[dict | None, dict[str, str]]:
    if not isinstance(data, dict):
        return None, {"_body": "Request body must be a JSON object."}

    errors: dict[str, str] = {}
    for key in sorted(set(data.keys()) - ALLOWED_ATTENDANCE_FIELDS):
        errors[str(key)] = "Unknown field is not allowed."

    cleaned: dict[str, str] = {}
    for field, validator in _FIELD_VALIDATORS:
        if field not in data or data[field] is None:
            errors[field] = f"{field} is required."
            continue
        val, err = validator(data[field])
        if err:
            errors[field] = err
        else:
            cleaned[field] = val  # type: ignore[assignment]

    if "track" not in data or data["track"] is None:
        cleaned["track"] = "LMD"
    else:
        track_val, track_err = validate_track(data["track"])
        if track_err:
            errors["track"] = track_err
        else:
            cleaned["track"] = track_val  # type: ignore[assignment]

    if "level" not in data or data["level"] is None:
        errors["level"] = "level is required."
    else:
        level_val, level_err = validate_level(data["level"], track=cleaned.get("track"))
        if level_err:
            errors["level"] = level_err
        else:
            cleaned["level"] = level_val  # type: ignore[assignment]

    if (
        cleaned.get("track") == "ING"
        and "specialty" in cleaned
        and cleaned["specialty"] != "INFORMATIQUE"
    ):
        errors["track"] = "ING program track is only available for Informatique."

    if errors:
        return None, errors
    return cleaned, {}


def validate_otp_email(value) -> tuple[str | None, str | None]:
    if not isinstance(value, str):
        return None, "invalid_email"
    email = value.strip().lower()
    if (
        not email.isascii()
        or len(email) > 254
        or not _OTP_EMAIL_RE.fullmatch(email)
    ):
        return None, "invalid_email"
    return email, None


def validate_otp_request(
    data, valid_events: Collection[str] = OTP_EVENT_SLUGS
) -> tuple[dict | None, dict[str, str]]:
    if not isinstance(data, dict) or any(not isinstance(key, str) for key in data):
        return None, {"_body": "invalid_request"}

    errors = {
        key: "invalid_request"
        for key in set(data) - OTP_REQUEST_FIELDS
    }
    cleaned: dict[str, str | None] = {}

    raw_name = data.get("full_name")
    if not isinstance(raw_name, str):
        errors["full_name"] = "invalid_full_name"
    else:
        name = unicodedata.normalize("NFKC", raw_name).strip()
        if (
            not 5 <= len(name) <= 50
            or "  " in name
            or any(
                char != " " and unicodedata.category(char)[0] not in ("L", "M")
                for char in name
            )
        ):
            errors["full_name"] = "invalid_full_name"
        else:
            cleaned["full_name"] = name

    registration_number = data.get("registration_number")
    if (
        not isinstance(registration_number, str)
        or not registration_number.isascii()
        or not re.fullmatch(r"[0-9]{6,20}", registration_number)
    ):
        errors["registration_number"] = "invalid_registration_number"
    else:
        cleaned["registration_number"] = registration_number

    raw_email = data.get("email")
    email, email_error = validate_otp_email(raw_email)
    if email_error:
        errors["email"] = email_error
    else:
        cleaned["email"] = email

    event = data.get("event")
    if not isinstance(event, str) or event not in valid_events:
        errors["event"] = "invalid_event"
    else:
        cleaned["event"] = event

    raw_speciality = data.get("speciality")
    if not isinstance(raw_speciality, str):
        errors["speciality"] = "invalid_speciality"
    else:
        speciality = SPECIALTY_MAP.get(raw_speciality.upper())
        if speciality not in {"INFORMATIQUE", "MATH", "PHYS", "CHIM"}:
            errors["speciality"] = "invalid_speciality"
        else:
            cleaned["speciality"] = speciality

    academic_fields_provided = "track" in data or "level" in data
    raw_track = data.get("track")
    if "track" not in data:
        track = "LMD"
    elif (
        isinstance(raw_track, str)
        and not raw_track.strip()
        and cleaned.get("speciality") != "INFORMATIQUE"
    ):
        track = "LMD"
    else:
        track, track_error = validate_track(raw_track)
        if track_error:
            errors["track"] = "invalid_track"
            track = ""

    if track == "ING" and cleaned.get("speciality") != "INFORMATIQUE":
        errors["track"] = "invalid_track"
        track = ""
    if track:
        cleaned["track"] = track

    raw_level = data.get("level")
    if track == "ING":
        if raw_level is None or (isinstance(raw_level, str) and not raw_level.strip()):
            cleaned["level"] = "Y1"
        else:
            level, level_error = validate_level(raw_level, track="ING")
            if level_error or level != "Y1":
                errors["level"] = "invalid_level"
            else:
                cleaned["level"] = level
    elif track == "LMD":
        if not academic_fields_provided:
            cleaned["level"] = None
        else:
            level, level_error = validate_level(raw_level, track="LMD")
            if level_error:
                errors["level"] = "invalid_level"
            else:
                cleaned["level"] = level

    lang = data.get("lang")
    if not isinstance(lang, str) or lang not in {"en", "ar"}:
        errors["lang"] = "invalid_lang"
    else:
        cleaned["lang"] = lang

    for field in ("form_token", "hp"):
        if not isinstance(data.get(field), str):
            errors[field] = "invalid_request"
    if "form_token" in data and isinstance(data["form_token"], str):
        cleaned["form_token"] = data["form_token"]
    if "hp" in data and isinstance(data["hp"], str):
        cleaned["hp"] = data["hp"]

    if errors:
        return None, errors
    return cleaned, {}
