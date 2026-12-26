import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field

from app.schemas.common import DecimalAsNumber

ToolStatus = Literal["available", "issued", "repair", "retired"]
ToolRentalStatus = Literal["issued", "overdue", "returned", "closed", "disputed"]


class ToolCreate(BaseModel):
    asset_code: str = Field(max_length=50)
    name: str = Field(max_length=120)
    condition: str = Field(max_length=100)
    daily_rate: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    default_deposit: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )


class ToolUpdate(BaseModel):
    # asset_code is intentionally absent: stable identifier, like machines.
    name: str | None = Field(default=None, max_length=120)
    condition: str | None = Field(default=None, max_length=100)
    daily_rate: Decimal | None = Field(
        default=None, ge=0, max_digits=10, decimal_places=2
    )
    default_deposit: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    status: ToolStatus | None = None


class ToolRead(BaseModel):
    id: uuid.UUID
    asset_code: str
    name: str
    status: ToolStatus
    condition: str
    daily_rate: DecimalAsNumber
    default_deposit: DecimalAsNumber | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ToolRentalCreate(BaseModel):
    """Issue a tool. The deposit is captured at issue time (OD-10 amounts
    remain per-transaction until the team fixes a universal policy)."""

    tool_id: uuid.UUID
    farmer_id: uuid.UUID
    expected_return_at: AwareDatetime
    deposit_amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    checkout_condition: str = Field(max_length=100)
    notes: str | None = None


class ToolReturn(BaseModel):
    """Record a return. late_days and late_charge are COMPUTED by the server
    (OD-10 default policy: daily_rate x late calendar days). A claimed
    late_charge may be supplied and is validated against the computed value.
    damage_charge is assessed by staff (non-negative); any charges above the
    deposit become a farmer receivable - they never disappear (ledger)."""

    returned_at: AwareDatetime
    return_condition: str = Field(max_length=100)
    damage_charge: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=2)
    late_charge: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    notes: str | None = None


class ToolRefund(BaseModel):
    notes: str | None = None


class ToolRentalRead(BaseModel):
    id: uuid.UUID
    tool_id: uuid.UUID
    farmer_id: uuid.UUID
    issued_by_user_id: uuid.UUID
    issued_at: datetime
    expected_return_at: datetime
    returned_at: datetime | None
    checkout_condition: str
    return_condition: str | None
    deposit_amount: DecimalAsNumber
    late_days: int
    late_charge: DecimalAsNumber
    damage_charge: DecimalAsNumber
    refund_due: DecimalAsNumber
    refund_paid: DecimalAsNumber
    status: ToolRentalStatus
    notes: str | None

    model_config = {"from_attributes": True}
