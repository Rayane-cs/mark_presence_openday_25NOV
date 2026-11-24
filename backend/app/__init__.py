import os
from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS


def create_app(test_config=None):
    load_dotenv()
    app = Flask(__name__)
    app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "")
    if test_config:
        app.config.update(test_config)

    origins = [o.strip() for o in os.environ.get("FRONTEND_ORIGIN", "").split(",") if o.strip()]
    if origins:
        CORS(app, resources={r"/api/*": {"origins": origins}}, supports_credentials=True)

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok"}), 200

    return app
