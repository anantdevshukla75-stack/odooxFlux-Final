import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field

from app.schemas.common import DecimalAsNumber

ServiceType = Literal["preventive", "repair"]
Severity = Literal["low", "medium", "high", "critical"]
BreakdownStatus = Literal["open", "in_repair", "resolved", "closed"]


class MaintenanceRecordCreate(BaseModel):
    service_type: ServiceType
    performed_at: AwareDatetime
    meter_hours_at_service: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    next_service_due_hours: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    cost_amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    mechanic_notes: str | None = None


class MaintenanceRecordRead(BaseModel):
    id: uuid.UUID
    machine_id: uuid.UUID
    service_type: ServiceType
    performed_at: datetime
    meter_hours_at_service: DecimalAsNumber
    next_service_due_hours: DecimalAsNumber | None
    cost_amount: DecimalAsNumber
    mechanic_notes: str | None
    performed_by_user_id: uuid.UUID | None
    created_at: datetime

    model_config = {"from_attributes": True}


class BreakdownCreate(BaseModel):
    machine_id: uuid.UUID
    job_id: uuid.UUID | None = None
    description: str = Field(max_length=500)
    severity: Severity


class BreakdownUpdate(BaseModel):
    status: BreakdownStatus | None = None
    severity: Severity | None = None
    assigned_mechanic_user_id: uuid.UUID | None = None
    resolution_notes: str | None = None


class BreakdownRead(BaseModel):
    """breakdowns has no created_at/updated_at columns (PLAN 4.3)."""

    id: uuid.UUID
    machine_id: uuid.UUID
    job_id: uuid.UUID | None
    reported_at: datetime
    description: str
    severity: Severity
    status: BreakdownStatus
    assigned_mechanic_user_id: uuid.UUID | None
    resolved_at: datetime | None
    resolution_notes: str | None

    model_config = {"from_attributes": True}


class SparePartCreate(BaseModel):
    sku: str = Field(max_length=60)
    name: str = Field(max_length=120)
    quantity_on_hand: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    reorder_level: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    unit: str = Field(max_length=30)
    unit_cost: Decimal = Field(ge=0, max_digits=12, decimal_places=2)


class SparePartRead(BaseModel):
    id: uuid.UUID
    sku: str
    name: str
    quantity_on_hand: DecimalAsNumber
    reorder_level: DecimalAsNumber
    unit: str
    unit_cost: DecimalAsNumber
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class SparePartUsageCreate(BaseModel):
    spare_part_id: uuid.UUID
    quantity_used: Decimal = Field(gt=0, max_digits=10, decimal_places=2)


class SparePartUsageRead(BaseModel):
    id: uuid.UUID
    breakdown_id: uuid.UUID
    spare_part_id: uuid.UUID
    quantity_used: DecimalAsNumber
    unit_cost_snapshot: DecimalAsNumber
    created_at: datetime

    model_config = {"from_attributes": True}
