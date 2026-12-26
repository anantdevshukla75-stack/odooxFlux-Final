"""Centralized API error handling (PLAN.md 5.1 error contract).

Every error response uses the shape:

    {"detail": {"code": "<MACHINE_READABLE_CODE>", "message": "<user-safe text>"}}

Frontends must never assume `detail` is a string. Validation errors additionally
carry `detail.errors` for field-level feedback. Stack traces are never exposed.
"""

from fastapi import FastAPI, Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


class ApiError(Exception):
    """Domain error with a stable machine-readable code and user-safe message.

    Raise from routers/services instead of bare HTTPException so every error
    conforms to the contract (e.g. ApiError(409, "ALLOCATION_CONFLICT", "...")).
    """

    def __init__(self, status_code: int, code: str, message: str) -> None:
        self.status_code = status_code
        self.code = code
        self.message = message
        super().__init__(message)


_STATUS_CODES = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "RESOURCE_NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    409: "CONFLICT",
    422: "VALIDATION_ERROR",
}


def _error_response(
    status_code: int, code: str, message: str, **extra: object
) -> JSONResponse:
    detail: dict[str, object] = {"code": code, "message": message}
    detail.update(extra)
    return JSONResponse(status_code=status_code, content={"detail": detail})


async def api_error_handler(request: Request, exc: ApiError) -> JSONResponse:
    return _error_response(exc.status_code, exc.code, exc.message)


async def http_exception_handler(
    request: Request, exc: StarletteHTTPException
) -> JSONResponse:
    # Details that already follow the contract (e.g. auth 401/403 dicts) pass
    # through unchanged; plain-string details (FastAPI internals) get wrapped.
    if isinstance(exc.detail, dict):
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})
    code = _STATUS_CODES.get(exc.status_code, f"HTTP_{exc.status_code}")
    return _error_response(exc.status_code, code, str(exc.detail))


async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    return _error_response(
        status.HTTP_422_UNPROCESSABLE_ENTITY,
        "VALIDATION_ERROR",
        "Request validation failed.",
        errors=jsonable_encoder(exc.errors()),
    )


def register_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ApiError, api_error_handler)
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
