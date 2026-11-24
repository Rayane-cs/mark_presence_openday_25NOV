from flask import Flask, Response, abort, current_app, jsonify, request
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


def enforce_body_size_limit() -> None:
    max_len = current_app.config.get("MAX_CONTENT_LENGTH")
    if max_len is not None and request.content_length is not None and request.content_length > max_len:
        abort(413)


def apply_security_headers(response: Response) -> Response:
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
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
