import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import DecimalAsNumber

PayStatus = Literal["pending", "approved", "paid"]
ClaimStatus = Literal[
    "planned", "documents_pending", "submitted", "approved", "rejected", "received"
]


class PayCalculateRequest(BaseModel):
    """Calculate one operator's pay for a period. Hours come from the
    operator's completed jobs (actual work windows); the rate is snapshotted
    from the operator record at calculation time (OD-11 policy open)."""

    operator_id: uuid.UUID
    period_start: date
    period_end: date


class OperatorPayRead(BaseModel):
    """operator_pay_records has no created_at/updated_at columns (PLAN 4.3)."""

    id: uuid.UUID
    operator_id: uuid.UUID
    job_id: uuid.UUID | None
    period_start: date
    period_end: date
    hours_worked: DecimalAsNumber
    rate_per_hour: DecimalAsNumber
    amount: DecimalAsNumber
    status: PayStatus
    paid_at: datetime | None

    model_config = {"from_attributes": True}


class SubsidyClaimCreate(BaseModel):
    machine_id: uuid.UUID
    scheme_name: str = Field(max_length=200)
    purchase_amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    expected_subsidy_percent: Decimal = Field(ge=0, le=100, max_digits=5, decimal_places=2)
    claimed_at: date | None = None
    notes: str | None = None


class SubsidyClaimUpdate(BaseModel):
    scheme_name: str | None = Field(default=None, max_length=200)
    purchase_amount: Decimal | None = Field(
        default=None, gt=0, max_digits=12, decimal_places=2
    )
    expected_subsidy_percent: Decimal | None = Field(
        default=None, ge=0, le=100, max_digits=5, decimal_places=2
    )
    claimed_at: date | None = None
    status: ClaimStatus | None = None
    received_amount: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2
    )
    notes: str | None = None


class SubsidyClaimRead(BaseModel):
    """subsidy_claims has no created_at/updated_at columns (PLAN 4.3)."""

    id: uuid.UUID
    machine_id: uuid.UUID
    scheme_name: str
    purchase_amount: DecimalAsNumber
    expected_subsidy_percent: DecimalAsNumber
    expected_amount: DecimalAsNumber
    claimed_at: date | None
    status: ClaimStatus
    received_amount: DecimalAsNumber | None
    notes: str | None

    model_config = {"from_attributes": True}
