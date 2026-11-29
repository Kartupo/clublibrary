"""Unified JSON error responses for Flask and Flask-JWT-Extended."""
from flask import jsonify
from werkzeug.exceptions import HTTPException


class APIError(Exception):
    """Raise from routes/services to return a consistent JSON error response."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def error_response(message: str, status_code: int):
    return jsonify({"error": message}), status_code


def register_error_handlers(app, jwt):
    @app.errorhandler(APIError)
    def handle_api_error(exc: APIError):
        return error_response(exc.message, exc.status_code)

    @app.errorhandler(HTTPException)
    def handle_http_exception(exc: HTTPException):
        message = exc.description or exc.name
        return error_response(message, exc.code or 500)

    @app.errorhandler(Exception)
    def handle_unexpected_error(exc: Exception):
        app.logger.exception("Unhandled server error: %s", exc)
        return error_response("Internal server error.", 500)

    @jwt.unauthorized_loader
    def handle_missing_token(_reason: str):
        return error_response("Authentication required. Please log in.", 401)

    @jwt.invalid_token_loader
    def handle_invalid_token(_reason: str):
        return error_response("Invalid authentication token. Please log in again.", 401)

    @jwt.expired_token_loader
    def handle_expired_token(_jwt_header, _jwt_payload):
        return error_response("Your session has expired. Please log in again.", 401)

    @jwt.revoked_token_loader
    def handle_revoked_token(_jwt_header, _jwt_payload):
        return error_response("Your session has ended. Please log in again.", 401)
