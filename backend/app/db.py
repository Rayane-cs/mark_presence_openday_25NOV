import ssl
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
    if url.startswith("mysql://"):
        url = "mysql+pymysql://" + url[len("mysql://") :]
    if not (url.startswith("mysql+pymysql://") or url.startswith("sqlite://")):
        raise RuntimeError("Unsupported DATABASE_URL scheme.")
    return url


def build_connect_args(url: str, config: dict) -> dict:
    if not url.startswith("mysql"):
        return {}

    connect_args: dict[str, Any] = {
        "connect_timeout": config.get("DB_CONNECT_TIMEOUT", 5),
        "read_timeout": config.get("DB_READ_TIMEOUT", 10),
        "write_timeout": config.get("DB_WRITE_TIMEOUT", 10),
    }

    ssl_mode = (config.get("DB_SSL_MODE") or "").strip().lower()
    ssl_ca = (config.get("DB_SSL_CA") or "").strip()

    if ssl_mode == "disabled":
        connect_args["ssl_disabled"] = True
    elif ssl_ca:
        verify_hostname = ssl_mode != "verify_ca"
        if "-----BEGIN" in ssl_ca:
            ctx = ssl.create_default_context(cadata=ssl_ca)
            if hasattr(ssl, "VERIFY_X509_STRICT"):
                ctx.verify_flags &= ~ssl.VERIFY_X509_STRICT
            ctx.check_hostname = verify_hostname
            ctx.verify_mode = ssl.CERT_REQUIRED
            connect_args["ssl"] = ctx
        else:
            connect_args["ssl"] = {
                "ca": ssl_ca,
                "check_hostname": verify_hostname,
                "verify_mode": True,
            }
    elif ssl_mode in ("required", "require"):
        connect_args["ssl"] = {"verify_mode": False}

    return connect_args


def get_engine_and_session(config: dict) -> tuple[Engine, sessionmaker[Session]]:
    global _engine, _engine_key, _session_factory

    url = normalize_db_url(config.get("DATABASE_URL", ""))
    key = (
        url,
        config.get("DB_SSL_CA", ""),
        config.get("DB_SSL_MODE", ""),
        config.get("DB_CONNECT_TIMEOUT", 5),
        config.get("DB_READ_TIMEOUT", 10),
        config.get("DB_WRITE_TIMEOUT", 10),
    )

    if _engine is None or _engine_key != key:
        if _engine is not None:
            _engine.dispose()
        _engine = create_engine(
            url,
            poolclass=NullPool,
            pool_pre_ping=True,
            connect_args=build_connect_args(url, config),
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
