import json
import re

from flask import Flask, Response, current_app, g, jsonify, request
from werkzeug.exceptions import RequestEntityTooLarge
from werkzeug.exceptions import HTTPException


_HTTP_ERROR_MAP = {
    400: ("bad_request", "Bad request."),
    401: ("unauthorized", "Authentication required."),
    403: ("forbidden", "Forbidden."),
    404: ("not_found", "Resource not found."),
    405: ("method_not_allowed", "Method not allowed."),
    413: ("payload_too_large", "Request body too large."),
    415: ("unsupported_media_type", "Content-Type must be application/json."),
    429: ("too_many_requests", "Too many requests. Please try again later."),
}
_BODY_METHODS = frozenset({"POST", "PATCH"})
MAX_ENCODED_BODY_BYTES = 4608
MAX_DECODED_BODY_BYTES = 2048
_HEX_BODY_RE = re.compile(rb"(?:[0-9a-fA-F]{2})*")


def _code_error(code: str):
    return jsonify({"code": code}), 400


def _reject_json_constant(value: str):
    raise ValueError(f"Invalid JSON constant: {value}")


def _unique_json_object(pairs: list[tuple[str, object]]) -> dict[str, object]:
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON key.")
        result[key] = value
    return result


def enforce_body_size_limit():
    if (
        request.method in _BODY_METHODS
        and request.content_length is not None
        and request.content_length > MAX_ENCODED_BODY_BYTES
    ):
        return _code_error("invalid_request")


def decode_hex_body():
    if request.method not in _BODY_METHODS:
        return None

    if request.content_length is not None and request.content_length > MAX_ENCODED_BODY_BYTES:
        return _code_error("invalid_request")

    try:
        raw_body = request.get_data(cache=True)
    except RequestEntityTooLarge:
        return _code_error("invalid_request")

    if len(raw_body) > MAX_ENCODED_BODY_BYTES:
        return _code_error("invalid_request")
    if not raw_body:
        g.request_json = {}
        return None
    if request.mimetype != "text/plain" or not _HEX_BODY_RE.fullmatch(raw_body):
        return _code_error("invalid_request")

    decoded = bytes.fromhex(raw_body.decode("ascii"))
    if len(decoded) > MAX_DECODED_BODY_BYTES:
        return _code_error("invalid_request")

    try:
        payload = json.loads(
            decoded.decode("utf-8"),
            parse_constant=_reject_json_constant,
            object_pairs_hook=_unique_json_object,
        )
    except (UnicodeDecodeError, ValueError):
        return _code_error("invalid_request")
    if not isinstance(payload, dict):
        return _code_error("invalid_request")

    g.request_json = payload
    return None


def apply_security_headers(response: Response) -> Response:
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    response.headers["Cache-Control"] = "no-store"
    if request.path.startswith("/api/admin"):
        response.headers["X-Robots-Tag"] = "noindex, nofollow"
    return response


def json_error(status: int, code: str, message: str, fields: dict | None = None):
    payload: dict = {"error": message, "code": code}
    if fields is not None:
        payload["fields"] = fields
    return jsonify(payload), status


def register_error_handlers(app: Flask) -> None:
    @app.errorhandler(HTTPException)
    def handle_http_exception(exc: HTTPException):
        status = exc.code or 500
        code, message = _HTTP_ERROR_MAP.get(
            status, (exc.name.lower().replace(" ", "_"), exc.name)
        )
        return json_error(status, code, message)

    @app.errorhandler(Exception)
    def handle_unexpected_exception(exc: Exception):
        app.logger.exception("Unhandled server error: %s", type(exc).__name__)
        return json_error(500, "internal_error", "Internal server error.")
