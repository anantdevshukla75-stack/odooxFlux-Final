import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import DecimalAsNumber

OperatorStatus = Literal["available", "assigned", "off_duty", "inactive"]


class OperatorCreate(BaseModel):
    full_name: str = Field(max_length=200)
    phone: str | None = Field(default=None, max_length=20)
    status: OperatorStatus = "available"
    hourly_rate: Decimal | None = Field(
        default=None, ge=0, max_digits=10, decimal_places=2
    )
    home_village_id: uuid.UUID | None = None


class OperatorUpdate(BaseModel):
    full_name: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=20)
    status: OperatorStatus | None = None
    hourly_rate: Decimal | None = Field(
        default=None, ge=0, max_digits=10, decimal_places=2
    )
    home_village_id: uuid.UUID | None = None


class OperatorRead(BaseModel):
    id: uuid.UUID
    full_name: str
    phone: str | None
    status: OperatorStatus
    hourly_rate: DecimalAsNumber | None
    home_village_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
