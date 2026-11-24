import getpass
import sys

import bcrypt

MIN_PASSWORD_LEN = 12
MAX_BCRYPT_BYTES = 72


def hash_password(password: str, rounds: int = 12) -> str:
    pw_bytes = password.encode("utf-8")
    if len(pw_bytes) < MIN_PASSWORD_LEN:
        raise ValueError(f"Password must be at least {MIN_PASSWORD_LEN} bytes.")
    if len(pw_bytes) > MAX_BCRYPT_BYTES:
        raise ValueError(f"Password must be at most {MAX_BCRYPT_BYTES} bytes for bcrypt.")
    return bcrypt.hashpw(pw_bytes, bcrypt.gensalt(rounds=rounds)).decode("utf-8")


def main() -> int:
    pw1 = getpass.getpass("Enter new admin password (12-72 bytes): ")
    pw2 = getpass.getpass("Confirm admin password: ")
    if pw1 != pw2:
        print("Passwords do not match.", file=sys.stderr)
        return 1
    try:
        hashed = hash_password(pw1, rounds=12)
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 1

    print(f"ADMIN_PASSWORD_HASH={hashed}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
