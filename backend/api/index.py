import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import create_app

app = create_app()

from flask import request, jsonify

@app.route("/__debug")
def _debug():
    return jsonify(version="debug-1", path=request.path, full_path=request.full_path)