import pytest

from app.validators import validate_attendance_payload, validate_otp_request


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
        "track": "LMD",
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
    assert cleaned["track"] == "LMD"
    assert cleaned["level"] == level.upper()


@pytest.mark.parametrize(
    ("raw_level", "expected"),
    [
        ("Y1", "Y1"),
        ("y2", "Y2"),
        ("Y3", "Y3"),
        ("1st year", "Y1"),
        ("2nd year", "Y2"),
        ("3rd year", "Y3"),
    ],
)
def test_valid_ing_levels_for_informatique(raw_level, expected):
    cleaned, errors = validate_attendance_payload(
        _valid_payload(specialty="INFORMATIQUE", track="ing", level=raw_level)
    )
    assert errors == {}
    assert cleaned["track"] == "ING"
    assert cleaned["level"] == expected


@pytest.mark.parametrize("specialty", ["MATH", "PHYS", "CHIM"])
def test_rejects_ing_track_for_non_informatique(specialty):
    cleaned, errors = validate_attendance_payload(
        _valid_payload(specialty=specialty, track="ING", level="Y1")
    )
    assert cleaned is None
    assert "track" in errors


@pytest.mark.parametrize("bad_level", ["L1", "L2", "L3", "M1", "M2"])
def test_rejects_lmd_levels_for_ing_track(bad_level):
    cleaned, errors = validate_attendance_payload(
        _valid_payload(specialty="INFORMATIQUE", track="ING", level=bad_level)
    )
    assert cleaned is None
    assert "level" in errors


@pytest.mark.parametrize("bad_level", ["Y1", "Y2", "Y3"])
def test_rejects_ing_levels_for_lmd_or_missing_track(bad_level):
    for extra in ({}, {"track": "LMD"}):
        cleaned, errors = validate_attendance_payload(
            _valid_payload(specialty="INFORMATIQUE", level=bad_level, **extra)
        )
        assert cleaned is None
        assert "level" in errors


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


def _otp_payload(**overrides):
    payload = {
        "full_name": "Amine Benali",
        "registration_number": "2025123456",
        "email": "student123@gmail.com",
        "event": "game_jam",
        "speciality": "INFORMATIQUE",
        "lang": "en",
        "form_token": "signed-token",
        "hp": "",
    }
    payload.update(overrides)
    return payload


def test_otp_request_uses_strict_fields_and_normalizes_name_email_and_speciality():
    cleaned, errors = validate_otp_request(
        _otp_payload(full_name="  Ａｍｉｎｅ Benali  ", email="STUDENT123@GMAIL.COM")
    )
    assert errors == {}
    assert cleaned == {
        "full_name": "Amine Benali",
        "registration_number": "2025123456",
        "email": "student123@gmail.com",
        "event": "game_jam",
        "speciality": "INFORMATIQUE",
        "track": "LMD",
        "level": None,
        "lang": "en",
        "form_token": "signed-token",
        "hp": "",
    }


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("registration_number", "１２３４５６"),
        ("registration_number", "123 456"),
        ("email", "student@example.com"),
        ("email", "student+tag@gmail.com"),
        ("email", "😀student@gmail.com"),
        ("event", "inactive_event"),
        ("speciality", "BIOLOGY"),
        ("lang", []),
        ("form_token", None),
        ("hp", 0),
    ],
)
def test_otp_request_rejects_invalid_values(field, value):
    cleaned, errors = validate_otp_request(_otp_payload(**{field: value}))
    assert cleaned is None
    assert field in errors


def test_otp_request_rejects_unknown_fields():
    cleaned, errors = validate_otp_request(_otp_payload(admin=True))
    assert cleaned is None
    assert errors == {"admin": "invalid_request"}


def test_otp_request_accepts_selected_lmd_program_and_level():
    cleaned, errors = validate_otp_request(_otp_payload(track="LMD", level="m2"))
    assert errors == {}
    assert cleaned["track"] == "LMD"
    assert cleaned["level"] == "M2"


def test_otp_request_assigns_first_year_for_ing():
    cleaned, errors = validate_otp_request(_otp_payload(track="ING"))
    assert errors == {}
    assert cleaned["track"] == "ING"
    assert cleaned["level"] == "Y1"


@pytest.mark.parametrize(
    ("speciality", "track", "level", "expected_error"),
    [
        ("INFORMATIQUE", "ING", "Y2", "level"),
        ("MATH", "ING", "Y1", "track"),
        ("INFORMATIQUE", "LMD", "Y1", "level"),
    ],
)
def test_otp_request_rejects_invalid_program_level_combinations(
    speciality, track, level, expected_error
):
    cleaned, errors = validate_otp_request(
        _otp_payload(speciality=speciality, track=track, level=level)
    )
    assert cleaned is None
    assert expected_error in errors
