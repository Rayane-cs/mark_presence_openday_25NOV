from typing import Any

from flask import current_app, g
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import NullPool


class Base(DeclarativeBase):
    pass


# Lazy module-level engine reused across warm serverless invocations.
_engine: Engine | None = None
_engine_key: tuple[Any, ...] | None = None
_session_factory: sessionmaker[Session] | None = None


def normalize_db_url(raw_url: str) -> str:
    url = (raw_url or "").strip()
    if not url:
        raise RuntimeError("DATABASE_URL is not configured.")
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://") :]
    if not (url.startswith("postgresql+psycopg://") or url.startswith("sqlite://")):
        raise RuntimeError("Unsupported DATABASE_URL scheme.")
    return url


def build_connect_args(url: str) -> dict[str, Any]:
    if url.startswith("postgresql+psycopg://"):
        return {"sslmode": "require", "prepare_threshold": None}
    return {}


def get_engine_and_session(config: dict) -> tuple[Engine, sessionmaker[Session]]:
    global _engine, _engine_key, _session_factory

    url = normalize_db_url(config.get("DATABASE_URL", ""))
    key = (url,)

    if _engine is None or _engine_key != key:
        if _engine is not None:
            _engine.dispose()
        _engine = create_engine(
            url,
            poolclass=NullPool,
            pool_pre_ping=True,
            connect_args=build_connect_args(url),
        )
        _session_factory = sessionmaker(bind=_engine, autoflush=False, expire_on_commit=False)
        _engine_key = key

    return _engine, _session_factory  # type: ignore[return-value]


def get_db() -> Session:
    if "db_session" not in g:
        _, session_factory = get_engine_and_session(current_app.config)
        g.db_session = session_factory()
    return g.db_session


def close_db(exception=None) -> None:
    session = g.pop("db_session", None)
    if session is not None:
        session.close()
