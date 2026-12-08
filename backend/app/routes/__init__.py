from flask import Flask

from app.routes.admin_api import admin_api_bp
from app.routes.admin_auth import admin_auth_bp
from app.routes.attendance import attendance_bp
from app.routes.health import health_bp
from app.routes.public import public_bp


def register_blueprints(app: Flask) -> None:
    app.register_blueprint(health_bp)
    app.register_blueprint(public_bp)
    app.register_blueprint(attendance_bp)
    app.register_blueprint(admin_auth_bp)
    app.register_blueprint(admin_api_bp)
