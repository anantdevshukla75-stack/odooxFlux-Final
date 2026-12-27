import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import DecimalAsNumber

MachineType = Literal["tractor", "seed_drill", "combine_harvester", "straw_reaper"]
MachineStatus = Literal[
    "available", "reserved", "in_use", "maintenance", "breakdown", "inactive"
]


class MachineCreate(BaseModel):
    asset_code: str = Field(max_length=50)
    name: str = Field(max_length=120)
    machine_type: MachineType
    compatible_service_id: uuid.UUID | None = None
    make_model: str | None = Field(default=None, max_length=120)
    current_meter_hours: Decimal = Field(
        default=Decimal("0"), ge=0, max_digits=12, decimal_places=2
    )
    status: MachineStatus = "available"
    next_service_due_hours: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    village_id: uuid.UUID | None = None


class MachineUpdate(BaseModel):
    # asset_code is intentionally absent: it is the stable fleet identifier.
    name: str | None = Field(default=None, max_length=120)
    machine_type: MachineType | None = None
    compatible_service_id: uuid.UUID | None = None
    make_model: str | None = Field(default=None, max_length=120)
    current_meter_hours: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    status: MachineStatus | None = None
    next_service_due_hours: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    village_id: uuid.UUID | None = None


class MachineRead(BaseModel):
    id: uuid.UUID
    asset_code: str
    name: str
    machine_type: MachineType
    compatible_service_id: uuid.UUID | None
    make_model: str | None
    current_meter_hours: DecimalAsNumber
    status: MachineStatus
    next_service_due_hours: DecimalAsNumber | None
    village_id: uuid.UUID | None
    village_name: str = ""
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
