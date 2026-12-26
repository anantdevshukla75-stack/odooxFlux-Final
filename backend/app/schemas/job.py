import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import DecimalAsNumber

JobStatus = Literal[
    "not_started", "in_progress", "awaiting_confirmation", "completed", "disputed"
]


class JobStart(BaseModel):
    start_meter_hours: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    operator_notes: str | None = None


class ExecutionUpdate(BaseModel):
    end_meter_hours: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    actual_area_acres: Decimal | None = Field(
        default=None, ge=0, max_digits=10, decimal_places=3
    )
    non_billable_minutes: int | None = Field(default=None, ge=0)
    operator_notes: str | None = None


class FarmerConfirmation(BaseModel):
    confirmed: bool
    confirmation_method: str = Field(max_length=40)
    notes: str | None = None


class JobRead(BaseModel):
    id: uuid.UUID
    booking_id: uuid.UUID
    machine_id: uuid.UUID
    operator_id: uuid.UUID
    started_at: datetime | None
    ended_at: datetime | None
    start_meter_hours: DecimalAsNumber | None
    end_meter_hours: DecimalAsNumber | None
    actual_area_acres: DecimalAsNumber | None
    billable_quantity: DecimalAsNumber | None
    non_billable_minutes: int
    completion_photo_key: str | None
    operator_notes: str | None
    farmer_confirmed: bool
    farmer_confirmed_at: datetime | None
    farmer_confirmation_method: str | None
    status: JobStatus
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
