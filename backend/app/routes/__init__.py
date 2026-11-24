from flask import Flask

from app.routes.attendance import attendance_bp
from app.routes.health import health_bp


def register_blueprints(app: Flask) -> None:
    app.register_blueprint(health_bp)
    app.register_blueprint(attendance_bp)
