from flask import jsonify
from werkzeug.exceptions import HTTPException


class APIError(Exception):
    """An error that is shown to the client as a JSON body."""

    def __init__(self, status, code, message, details=None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.details = details


def error_response(status, code, message, details=None):
    body = {"error": code, "message": message}
    if details:
        body["details"] = details
    return jsonify(body), status


def register_error_handlers(app):
    @app.errorhandler(APIError)
    def handle_api_error(err):
        return error_response(err.status, err.code, err.message, err.details)

    @app.errorhandler(HTTPException)
    def handle_http_error(err):
        code = (err.name or "error").lower().replace(" ", "_")
        return error_response(err.code, code, err.description)

    @app.errorhandler(Exception)
    def handle_unexpected(err):
        app.logger.warning("unhandled %s", type(err).__name__, exc_info=err)
        return error_response(500, "internal_error", "something went wrong")
