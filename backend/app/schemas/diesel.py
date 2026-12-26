import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import AwareDatetime, BaseModel, Field

from app.schemas.common import DecimalAsNumber


class DieselLogCreate(BaseModel):
    machine_id: uuid.UUID
    job_id: uuid.UUID | None = None
    filled_at: AwareDatetime
    quantity_litres: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    cost_amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    odometer_or_meter_hours: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    notes: str | None = None


class DieselLogRead(BaseModel):
    """diesel_logs has no created_at/updated_at columns (PLAN 4.3)."""

    id: uuid.UUID
    machine_id: uuid.UUID
    job_id: uuid.UUID | None
    filled_at: datetime
    quantity_litres: DecimalAsNumber
    cost_amount: DecimalAsNumber
    odometer_or_meter_hours: DecimalAsNumber | None
    receipt_photo_key: str | None
    recorded_by_user_id: uuid.UUID
    notes: str | None

    model_config = {"from_attributes": True}


class MachineCostSummary(BaseModel):
    """Running-cost snapshot per PLAN 5.13: diesel + maintenance + spare
    parts attributable to the machine. Income is NOT included here (see
    /reports/machine-performance)."""

    machine_id: uuid.UUID
    asset_code: str
    name: str
    from_at: datetime | None
    to_at: datetime | None
    diesel_litres: DecimalAsNumber
    diesel_cost: DecimalAsNumber
    diesel_entries: int
    maintenance_cost: DecimalAsNumber
    maintenance_records: int
    spare_parts_cost: DecimalAsNumber
    total_running_cost: DecimalAsNumber
