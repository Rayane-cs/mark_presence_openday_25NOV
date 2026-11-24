import argparse
from pathlib import Path
import sys

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import load_config
from app.mailer import (
    _sanitize_error,
    build_confirmation_message,
    is_email_configured,
    send_smtp_message,
)
from app.validators import validate_email


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Send one InfoBrains test confirmation email via Gmail SMTP."
    )
    parser.add_argument("recipient", help="Destination email address")
    args = parser.parse_args(argv)

    cleaned_email, err = validate_email(args.recipient)
    if err or not cleaned_email:
        print(f"Invalid recipient email: {err}", file=sys.stderr)
        return 2

    load_dotenv(BACKEND_DIR / ".env")
    config = load_config()
    if not is_email_configured(config):
        print(
            "Missing GMAIL_USER, GMAIL_APP_PASSWORD, or MAIL_FROM in environment / backend/.env.",
            file=sys.stderr,
        )
        return 1

    msg, message_id = build_confirmation_message(
        full_name="InfoBrains Test Student",
        registration_number="TEST-0000",
        specialty="INFORMATIQUE",
        level="L3",
        email=cleaned_email,
        config=config,
    )
    try:
        send_smtp_message(msg, config=config)
    except Exception as exc:
        safe_err = _sanitize_error(exc, secret=config.get("GMAIL_APP_PASSWORD", ""))
        print(f"Failed to send test email: {safe_err}", file=sys.stderr)
        return 1

    print(f"Test confirmation email sent to {cleaned_email} (Message-ID: {message_id})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
