import uuid
from datetime import datetime
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field

AssignmentStatus = Literal["scheduled", "started", "completed", "cancelled"]


class AllocationRequest(BaseModel):
    machine_id: uuid.UUID
    operator_id: uuid.UUID
    start_at: AwareDatetime
    end_at: AwareDatetime
    buffer_before_minutes: int = Field(default=0, ge=0, le=240)
    buffer_after_minutes: int = Field(default=0, ge=0, le=240)


class RescheduleRequest(BaseModel):
    """Buffers are explicit (no defaults) so a reschedule never silently
    drops travel time."""

    start_at: AwareDatetime
    end_at: AwareDatetime
    buffer_before_minutes: int = Field(ge=0, le=240)
    buffer_after_minutes: int = Field(ge=0, le=240)


class AssignmentCancel(BaseModel):
    reason: str = Field(min_length=1, max_length=500)


class AssignmentBlock(BaseModel):
    """A scheduled reservation rendered as a calendar block: planned window,
    travel buffers, and the names the schedule UI needs to display."""

    id: uuid.UUID
    booking_id: uuid.UUID
    booking_code: str
    farmer_name: str
    village_name: str | None
    machine_id: uuid.UUID
    machine_asset_code: str
    machine_name: str
    operator_id: uuid.UUID
    operator_name: str
    start_at: datetime
    end_at: datetime
    buffer_before_minutes: int
    buffer_after_minutes: int
    origin_village_id: uuid.UUID | None
    destination_village_id: uuid.UUID | None
    status: AssignmentStatus


class AssignmentRead(BaseModel):
    id: uuid.UUID
    booking_id: uuid.UUID
    machine_id: uuid.UUID
    operator_id: uuid.UUID
    start_at: datetime
    end_at: datetime
    buffer_before_minutes: int
    buffer_after_minutes: int
    origin_village_id: uuid.UUID | None
    destination_village_id: uuid.UUID | None
    status: AssignmentStatus
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class MachineSlot(BaseModel):
    machine_id: uuid.UUID
    name: str
    asset_code: str
    available: bool
    reason: str | None


class OperatorSlot(BaseModel):
    operator_id: uuid.UUID
    full_name: str
    available: bool
    reason: str | None


class AvailabilityResponse(BaseModel):
    machines: list[MachineSlot]
    operators: list[OperatorSlot]


class SlotSuggestion(BaseModel):
    """One concrete bookable window: a machine AND an operator who are both
    free for the entire slot, with the caller's intended buffers included."""

    start_at: datetime
    end_at: datetime
    machine_id: uuid.UUID
    machine_asset_code: str
    machine_name: str
    operator_id: uuid.UUID
    operator_name: str


class SlotSuggestionsResponse(BaseModel):
    service_id: uuid.UUID
    from_at: datetime
    to_at: datetime
    duration_minutes: int
    buffer_before_minutes: int
    buffer_after_minutes: int
    slots: list[SlotSuggestion]
