import argparse
from pathlib import Path
import smtplib
import sys

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import load_config
from app.otp_mailer import build_otp_message, send_otp_message
from app.validators import validate_otp_email


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Send one InfoBrains OTP test email via Gmail SMTP."
    )
    parser.add_argument("recipient", help="Destination email address")
    parser.add_argument("--lang", choices=("en", "ar"), default="en")
    args = parser.parse_args(argv)

    cleaned_email, err = validate_otp_email(args.recipient)
    if err or not cleaned_email:
        print(f"Invalid recipient email: {err}", file=sys.stderr)
        return 2

    load_dotenv(BACKEND_DIR / ".env")
    config = load_config()
    if not all(config.get(key) for key in ("GMAIL_USER", "GMAIL_APP_PASSWORD", "MAIL_FROM")):
        print(
            "Missing GMAIL_USER, GMAIL_APP_PASSWORD, or MAIL_FROM in environment / backend/.env.",
            file=sys.stderr,
        )
        return 1

    msg = build_otp_message(cleaned_email, "12345678", args.lang, config)
    try:
        send_otp_message(msg, config=config)
    except (OSError, smtplib.SMTPException, ValueError):
        print("Failed to send test email. Check the SMTP configuration.", file=sys.stderr)
        return 1

    print(f"Test OTP email sent to {cleaned_email}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
