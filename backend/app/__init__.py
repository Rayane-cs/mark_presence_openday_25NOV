from dotenv import load_dotenv
from flask import Flask
from flask_cors import CORS

from app.config import load_config, parse_origins
from app.db import close_db
from app.routes import register_blueprints
from app.security import (
    apply_security_headers,
    decode_hex_body,
    enforce_body_size_limit,
    register_error_handlers,
)


def create_app(test_config=None):
    if not test_config or not test_config.get("TESTING"):
        load_dotenv()

    app = Flask(__name__)
    app.config.from_mapping(load_config())

    if test_config:
        app.config.update(test_config)
        if "FRONTEND_ORIGIN" in test_config and "FRONTEND_ORIGINS" not in test_config:
            app.config["FRONTEND_ORIGINS"] = parse_origins(test_config["FRONTEND_ORIGIN"])

    origins = app.config.get("FRONTEND_ORIGINS") or []
    if origins:
        CORS(
            app,
            resources={r"/api/*": {"origins": origins}},
            supports_credentials=True,
            methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
            allow_headers=[
                "Content-Type",
                "Authorization",
                "X-Requested-With",
                "X-CSRF-Token",
            ],
        )

    app.before_request(enforce_body_size_limit)
    app.before_request(decode_hex_body)
    app.after_request(apply_security_headers)
    app.teardown_appcontext(close_db)
    register_error_handlers(app)
    register_blueprints(app)

    return app
