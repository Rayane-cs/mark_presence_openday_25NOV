from sqlalchemy.orm import Session


def trigger_confirmation_email(attendance, db: Session) -> None:
    """Post-commit confirmation email hook (implemented in Prompt 5)."""
    return None
