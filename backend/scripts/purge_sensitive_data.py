import argparse
from datetime import timedelta
from pathlib import Path
import sys

from sqlalchemy import delete, func, or_, select

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from dotenv import load_dotenv

from app import create_app
from app.db import get_db
from app.models import AdminSession, LoginAttempt, OtpChallenge, RateEvent, SecurityEvent
from app.time_utils import utc_now


def purge_expired_records(db, now=None, apply=False) -> dict[str, int]:
    current_time = now or utc_now()
    one_day_ago = current_time - timedelta(days=1)
    thirty_days_ago = current_time - timedelta(days=30)
    conditions = {
        "otp_challenges": (
            OtpChallenge,
            or_(OtpChallenge.consumed_at.is_not(None), OtpChallenge.expires_at <= current_time),
        ),
        "rate_events": (RateEvent, RateEvent.created_at < one_day_ago),
        "login_attempts": (LoginAttempt, LoginAttempt.attempted_at < one_day_ago),
        "admin_sessions": (
            AdminSession,
            or_(AdminSession.revoked_at.is_not(None), AdminSession.expires_at <= current_time),
        ),
        "security_events": (SecurityEvent, SecurityEvent.created_at < thirty_days_ago),
    }

    counts = {}
    for table, (model, condition) in conditions.items():
        if apply:
            result = db.execute(
                delete(model)
                .where(condition)
                .execution_options(synchronize_session=False)
            )
            counts[table] = max(0, result.rowcount or 0)
        else:
            counts[table] = int(
                db.scalar(select(func.count()).select_from(model).where(condition)) or 0
            )

    if apply:
        db.commit()
    return counts


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Report or purge expired OTP, rate-limit, admin-session, and security-event data."
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Delete eligible rows. Without this flag, only counts are reported.",
    )
    args = parser.parse_args(argv)

    load_dotenv(BACKEND_DIR / ".env")
    app = create_app()
    with app.app_context():
        counts = purge_expired_records(get_db(), apply=args.apply)

    for table, count in counts.items():
        print(f"{table}: {count}")
    print("Purge applied." if args.apply else "Dry run only. Re-run with --apply to delete these rows.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
