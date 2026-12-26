import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, Column, DateTime, Index, Numeric, Text
from sqlmodel import Field, SQLModel


class Invoice(SQLModel, table=True):
    __tablename__ = "invoices"
    __table_args__ = (
        CheckConstraint(
            "status IN ('draft', 'issued', 'partially_paid', 'paid', 'overdue', 'void')",
            name="ck_invoices_status",
        ),
        CheckConstraint("subtotal >= 0", name="ck_invoices_subtotal"),
        CheckConstraint("discount_amount >= 0", name="ck_invoices_discount"),
        CheckConstraint("adjustment_amount >= 0", name="ck_invoices_adjustment"),
        CheckConstraint("total_amount >= 0", name="ck_invoices_total"),
        CheckConstraint("amount_paid >= 0", name="ck_invoices_amount_paid"),
        CheckConstraint("balance_due >= 0", name="ck_invoices_balance_due"),
        Index("ix_invoices_farmer_status_issued_at", "farmer_id", "status", "issued_at"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    invoice_number: str = Field(max_length=50, unique=True)
    farmer_id: uuid.UUID = Field(foreign_key="farmers.id", ondelete="RESTRICT")
    booking_id: uuid.UUID | None = Field(
        default=None, foreign_key="bookings.id", ondelete="RESTRICT"
    )
    issued_at: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False))
    due_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    subtotal: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(12, 2), nullable=False))
    discount_amount: Decimal = Field(
        default=Decimal("0"), sa_column=Column(Numeric(12, 2), nullable=False)
    )
    adjustment_amount: Decimal = Field(
        default=Decimal("0"), sa_column=Column(Numeric(12, 2), nullable=False)
    )
    total_amount: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(12, 2), nullable=False))
    # Cached/derived carefully in transactional services; never trust client values.
    amount_paid: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(12, 2), nullable=False))
    balance_due: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(12, 2), nullable=False))
    status: str = Field(default="draft", max_length=20)
    notes: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class InvoiceItem(SQLModel, table=True):
    __tablename__ = "invoice_items"
    __table_args__ = (
        CheckConstraint("unit IN ('hour', 'acre', 'day')", name="ck_invoice_items_unit"),
        CheckConstraint("quantity > 0", name="ck_invoice_items_quantity_positive"),
        CheckConstraint("rate >= 0", name="ck_invoice_items_rate"),
        CheckConstraint("line_total >= 0", name="ck_invoice_items_line_total"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    invoice_id: uuid.UUID = Field(foreign_key="invoices.id", ondelete="RESTRICT", index=True)
    job_id: uuid.UUID | None = Field(
        default=None, foreign_key="jobs.id", ondelete="RESTRICT"
    )
    description: str = Field(max_length=200)
    quantity: Decimal = Field(sa_column=Column(Numeric(12, 3), nullable=False))
    unit: str = Field(max_length=10)
    rate: Decimal = Field(sa_column=Column(Numeric(12, 2), nullable=False))
    # Server-calculated from quantity * rate; never accepted from the client.
    line_total: Decimal = Field(sa_column=Column(Numeric(12, 2), nullable=False))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class Payment(SQLModel, table=True):
    """Append-only payment ledger; corrections use reversal/refund workflows, not deletes."""

    __tablename__ = "payments"
    __table_args__ = (
        CheckConstraint("method IN ('cash', 'upi', 'other')", name="ck_payments_method"),
        CheckConstraint("amount > 0", name="ck_payments_amount_positive"),
        Index("ix_payments_invoice_paid_at", "invoice_id", "paid_at"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    invoice_id: uuid.UUID = Field(foreign_key="invoices.id", ondelete="RESTRICT")
    farmer_id: uuid.UUID = Field(foreign_key="farmers.id", ondelete="RESTRICT")
    amount: Decimal = Field(sa_column=Column(Numeric(12, 2), nullable=False))
    method: str = Field(max_length=10)
    reference_number: str | None = Field(default=None, max_length=100)
    paid_at: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False))
    received_by_user_id: uuid.UUID = Field(foreign_key="users.id", ondelete="RESTRICT")
    notes: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
