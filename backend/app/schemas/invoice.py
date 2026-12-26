import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field, model_validator

from app.schemas.common import DecimalAsNumber

InvoiceStatus = Literal["draft", "issued", "partially_paid", "paid", "overdue", "void"]
PaymentMethod = Literal["cash", "upi", "other"]


class InvoiceCreate(BaseModel):
    """Generate an invoice from a booking's completed job. Retry-safe: an
    existing invoice for the booking is returned instead of duplicating."""

    booking_id: uuid.UUID


class PaymentCreate(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    method: PaymentMethod
    reference_number: str | None = Field(default=None, max_length=100)
    paid_at: AwareDatetime | None = None  # defaults to now (UTC)
    notes: str | None = None


class ReminderCreate(BaseModel):
    """Staff logs that a Hindi reminder was copied/sent. Delivery is NEVER
    implied by the backend generating text (AGENT.md 1.4).

    The already-deployed frontend sends {channel, message_preview}; those are
    accepted as aliases so both shapes work without a frontend redeploy."""

    message: str | None = Field(default=None, max_length=1000)
    method: str | None = Field(default=None, max_length=40)
    channel: str | None = Field(default=None, max_length=40)
    message_preview: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def _merge_aliases(self) -> "ReminderCreate":
        if not self.message and self.message_preview:
            self.message = self.message_preview
        if not self.method and self.channel:
            self.method = self.channel
        if not self.message or not self.message.strip():
            raise ValueError("message (or message_preview) is required")
        return self


class InvoiceItemRead(BaseModel):
    id: uuid.UUID
    job_id: uuid.UUID | None
    description: str
    quantity: DecimalAsNumber
    unit: str
    rate: DecimalAsNumber
    line_total: DecimalAsNumber
    created_at: datetime

    model_config = {"from_attributes": True}


class PaymentRead(BaseModel):
    id: uuid.UUID
    invoice_id: uuid.UUID
    farmer_id: uuid.UUID
    amount: DecimalAsNumber
    method: PaymentMethod
    reference_number: str | None
    paid_at: datetime
    received_by_user_id: uuid.UUID
    notes: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class InvoiceRead(BaseModel):
    id: uuid.UUID
    invoice_number: str
    farmer_id: uuid.UUID
    booking_id: uuid.UUID | None
    issued_at: datetime
    due_at: datetime | None
    subtotal: DecimalAsNumber
    discount_amount: DecimalAsNumber
    adjustment_amount: DecimalAsNumber
    total_amount: DecimalAsNumber
    amount_paid: DecimalAsNumber
    balance_due: DecimalAsNumber
    status: InvoiceStatus
    notes: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ReminderEntry(BaseModel):
    """One logged reminder (copy/send action recorded by staff)."""

    message: str
    method: str | None
    created_at: datetime
    actor_user_id: uuid.UUID | None


class InvoiceDetail(InvoiceRead):
    farmer_name: str = ""
    items: list[InvoiceItemRead] = Field(default_factory=list)
    payments: list[PaymentRead] = Field(default_factory=list)
    reminders: list[ReminderEntry] = Field(default_factory=list)


class ReminderLogged(BaseModel):
    logged: bool
    message: str
