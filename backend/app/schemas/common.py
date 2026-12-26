"""Shared request/response building blocks for list endpoints (PLAN.md 5.1).

Lists use `?limit=20&offset=0` and return a `Page[T]` with pagination metadata.
Bounds (1..100) prevent clients from dumping entire tables in one request.
"""

from decimal import Decimal
from typing import Annotated, Generic, TypeVar

from fastapi import Depends, Query
from pydantic import BaseModel, Field, PlainSerializer

T = TypeVar("T")

DEFAULT_LIMIT = 20
MAX_LIMIT = 100

# PLAN.md 5.1: decimal values travel as JSON numbers, while the backend keeps
# exact Decimal arithmetic internally. Plain Decimal would serialize as a
# string, so Read schemas use this alias to emit JSON numbers.
DecimalAsNumber = Annotated[Decimal, PlainSerializer(float, return_type=float)]


class PaginationParams:
    """Common `limit`/`offset` query parameters for every list endpoint."""

    def __init__(
        self,
        limit: int = Query(
            DEFAULT_LIMIT,
            ge=1,
            le=MAX_LIMIT,
            description="Page size (1-100).",
        ),
        offset: int = Query(0, ge=0, description="Number of rows to skip."),
    ) -> None:
        self.limit = limit
        self.offset = offset


# Cleaner endpoint signatures: `pagination: PaginationDep`
PaginationDep = Annotated[PaginationParams, Depends(PaginationParams)]


class Page(BaseModel, Generic[T]):
    """Standard list response: one page of items plus pagination metadata."""

    items: list[T]
    total: int = Field(description="Total rows matching the query (across all pages).")
    limit: int
    offset: int
