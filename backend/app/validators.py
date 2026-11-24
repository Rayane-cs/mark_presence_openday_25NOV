import re
import unicodedata

ALLOWED_ATTENDANCE_FIELDS = frozenset(
    {"full_name", "registration_number", "specialty", "level", "email"}
)

SPECIALTY_MAP = {
    "INFORMATIQUE": "INFORMATIQUE",
    "CS": "INFORMATIQUE",
    "MATH": "MATH",
    "PHYS": "PHYS",
    "CHIM": "CHIM",
    "CHIMIC": "CHIM",
}

VALID_LEVELS = frozenset({"L1", "L2", "L3", "M1", "M2"})

_REG_RE = re.compile(r"^[A-Z0-9/-]{4,30}$")
_EMAIL_LOCAL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?$")
_EMAIL_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")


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


def validate_level(value) -> tuple[str | None, str | None]:
    if not isinstance(value, str) or _has_control_chars(value):
        return None, "Level must be one of: L1, L2, L3, M1, M2."
    normalized = value.strip(" ").upper()
    if normalized not in VALID_LEVELS:
        return None, "Level must be one of: L1, L2, L3, M1, M2."
    return normalized, None


_FIELD_VALIDATORS = (
    ("full_name", validate_full_name),
    ("registration_number", validate_registration_number),
    ("specialty", validate_specialty),
    ("level", validate_level),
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

    if errors:
        return None, errors
    return cleaned, {}
