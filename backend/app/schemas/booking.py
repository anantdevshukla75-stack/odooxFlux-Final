import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field

from app.schemas.common import DecimalAsNumber

RequestSource = Literal["call", "missed_call", "whatsapp", "walk_in", "group", "other"]

ACTIVE_BOOKING_STATUSES = ("requested", "queued", "confirmed")


class BookingCreate(BaseModel):
    farmer_id: uuid.UUID
    field_id: uuid.UUID
    rental_service_id: uuid.UUID
    request_source: RequestSource
    crop: str = Field(max_length=60)
    requested_start_at: AwareDatetime | None = None
    requested_end_at: AwareDatetime | None = None
    requested_quantity: Decimal | None = Field(
        default=None, gt=0, max_digits=12, decimal_places=3
    )
    area_acres_snapshot: Decimal | None = Field(
        default=None, gt=0, max_digits=10, decimal_places=3
    )
    priority: int = Field(default=0, ge=0)
    group_name: str | None = Field(default=None, max_length=120)
    notes: str | None = None


class BookingUpdate(BaseModel):
    """Update request details. A `priority` change (queue jump) requires a
    reason, which is written to the audit log as an override."""

    crop: str | None = Field(default=None, max_length=60)
    requested_start_at: AwareDatetime | None = None
    requested_end_at: AwareDatetime | None = None
    requested_quantity: Decimal | None = Field(
        default=None, gt=0, max_digits=12, decimal_places=3
    )
    group_name: str | None = Field(default=None, max_length=120)
    notes: str | None = None
    priority: int | None = Field(default=None, ge=0)
    reason: str | None = Field(default=None, max_length=500)


class BookingRead(BaseModel):
    id: uuid.UUID
    booking_code: str
    farmer_id: uuid.UUID
    field_id: uuid.UUID
    rental_service_id: uuid.UUID
    requested_by_user_id: uuid.UUID | None
    request_source: RequestSource
    crop: str
    requested_start_at: datetime | None
    requested_end_at: datetime | None
    requested_quantity: DecimalAsNumber | None
    area_acres_snapshot: DecimalAsNumber | None
    priority: int
    queue_position: int | None
    group_name: str | None
    agreed_rate: DecimalAsNumber | None
    status: str
    notes: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class BookingStatusChange(BaseModel):
    """Body for cancel/reject; the reason is mandatory and audited."""

    reason: str = Field(min_length=1, max_length=500)


class QueueItemRead(BookingRead):
    """Queue view item. `queue_position` is computed live from the global
    fair-queue order (priority ASC, then FIFO), never the stored snapshot.
    Farmer/service/field/village names are embedded for the queue UI."""

    queue_position: int
    farmer_name: str = ""
    village_name: str = ""
    field_name: str = ""
    service_name: str = ""
