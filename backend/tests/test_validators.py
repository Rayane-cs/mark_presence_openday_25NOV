import pytest

from app.validators import validate_attendance_payload


def _valid_payload(**overrides):
    base = {
        "full_name": "Amine Benali",
        "registration_number": "2024/1234",
        "specialty": "INFORMATIQUE",
        "level": "L3",
        "email": "amine.benali@example.com",
    }
    base.update(overrides)
    return base


def test_valid_payload_and_normalizations():
    cleaned, errors = validate_attendance_payload(
        {
            "full_name": "  Élodie   Château-Lévêque   d\u2019Artagnan ",
            "registration_number": " 2025 / inf - 042 ",
            "specialty": "cs",
            "level": "m1",
            "email": "  Student.Name+OpenDay@USTHB.DZ  ",
        }
    )
    assert errors == {}
    assert cleaned == {
        "full_name": "Élodie Château-Lévêque d'Artagnan",
        "registration_number": "2025/INF-042",
        "specialty": "INFORMATIQUE",
        "level": "M1",
        "email": "student.name+openday@usthb.dz",
    }


def test_unicode_arabic_and_nfd_accents():
    cleaned, errors = validate_attendance_payload(
        _valid_payload(full_name="  محمد   أمين  بن علي  ")
    )
    assert errors == {}
    assert cleaned["full_name"] == "محمد أمين بن علي"

    cleaned_nfd, errors_nfd = validate_attendance_payload(
        _valid_payload(full_name="  e\u0301le\u0300ve  test ")
    )
    assert errors_nfd == {}
    assert cleaned_nfd["full_name"] == "élève test"


@pytest.mark.parametrize(
    ("raw_specialty", "expected"),
    [
        ("cs", "INFORMATIQUE"),
        ("CS", "INFORMATIQUE"),
        ("informatique", "INFORMATIQUE"),
        ("math", "MATH"),
        ("MATH", "MATH"),
        ("phys", "PHYS"),
        ("PHYS", "PHYS"),
        ("chimic", "CHIM"),
        ("CHIMIC", "CHIM"),
        ("chim", "CHIM"),
    ],
)
def test_specialty_aliases_and_canonical_values(raw_specialty, expected):
    cleaned, errors = validate_attendance_payload(_valid_payload(specialty=raw_specialty))
    assert errors == {}
    assert cleaned["specialty"] == expected


@pytest.mark.parametrize("level", ["l1", "L2", "L3", "m1", "M2"])
def test_valid_levels(level):
    cleaned, errors = validate_attendance_payload(_valid_payload(level=level))
    assert errors == {}
    assert cleaned["level"] == level.upper()


def test_rejects_unknown_fields_and_missing_fields():
    cleaned, errors = validate_attendance_payload(
        {
            "full_name": "Ali Test",
            "is_admin": True,
            "email_status": "sent",
        }
    )
    assert cleaned is None
    assert "is_admin" in errors
    assert "email_status" in errors
    assert "registration_number" in errors
    assert "specialty" in errors
    assert "level" in errors
    assert "email" in errors


def test_rejects_non_object_and_wrong_field_types():
    assert validate_attendance_payload(["not", "a", "dict"])[1] == {
        "_body": "Request body must be a JSON object."
    }
    cleaned, errors = validate_attendance_payload(
        _valid_payload(full_name=123, registration_number=["2024"], email={"a": "b"})
    )
    assert cleaned is None
    assert set(errors) == {"full_name", "registration_number", "email"}


@pytest.mark.parametrize(
    ("field", "bad_value"),
    [
        # SQL injection attempts
        ("full_name", "' OR '1'='1"),
        ("full_name", "Robert'); DROP TABLE attendances;--"),
        ("registration_number", "2024' OR 1=1--"),
        ("registration_number", "2024;DROP"),
        ("email", "admin'--@example.com"),
        ("email", "' or 1=1@example.com"),
        # HTML / XSS / script tags
        ("full_name", "<script>alert(1)</script>"),
        ("full_name", "<img src=x onerror=alert(1)>"),
        ("registration_number", "<SCRIPT>"),
        ("email", "<script>@example.com"),
        # Control chars / CRLF / null bytes
        ("full_name", "Ali\x00Mohamed"),
        ("full_name", "Ali\r\nMohamed"),
        ("registration_number", "2024\n1234"),
        ("email", "user@example.com\r\nBcc:evil@example.com"),
        # Oversized values
        ("full_name", "A" * 121),
        ("registration_number", "A" * 31),
        ("email", ("a" * 245) + "@example.com"),
        # Invalid formats & boundary violations
        ("full_name", "A"),
        ("full_name", "--"),
        ("full_name", "Ali 123"),
        ("registration_number", "ABC"),
        ("registration_number", "----"),
        ("registration_number", "2024_1234"),
        ("email", "not-an-email"),
        ("email", "user@localhost"),
        ("email", "a..b@example.com"),
        ("email", ".user@example.com"),
        ("email", "user@-example.com"),
        ("email", "user@127.0.0.1"),
        ("specialty", "BIOLOGY"),
        ("level", "M3"),
    ],
)
def test_rejects_invalid_and_malicious_inputs(field, bad_value):
    cleaned, errors = validate_attendance_payload(_valid_payload(**{field: bad_value}))
    assert cleaned is None
    assert field in errors
