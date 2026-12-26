import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import DecimalAsNumber

BillingUnit = Literal["hour", "acre", "day"]


class ServiceCreate(BaseModel):
    name: str = Field(max_length=120)
    description: str | None = None
    billing_unit: BillingUnit
    base_rate: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    is_active: bool = True
    requires_machine: bool = True
    requires_operator: bool = True


class ServiceUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    description: str | None = None
    billing_unit: BillingUnit | None = None
    base_rate: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    is_active: bool | None = None
    requires_machine: bool | None = None
    requires_operator: bool | None = None


class ServiceRead(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    billing_unit: BillingUnit
    base_rate: DecimalAsNumber
    is_active: bool
    requires_machine: bool
    requires_operator: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
