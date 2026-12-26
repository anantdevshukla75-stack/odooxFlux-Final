import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, Column, DateTime, Index, Numeric, Text, text
from sqlmodel import Field, SQLModel


class Tool(SQLModel, table=True):
    __tablename__ = "tools"
    __table_args__ = (
        CheckConstraint(
            "status IN ('available', 'issued', 'repair', 'retired')",
            name="ck_tools_status",
        ),
        CheckConstraint("daily_rate >= 0", name="ck_tools_daily_rate"),
        CheckConstraint("default_deposit IS NULL OR default_deposit >= 0", name="ck_tools_default_deposit"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    asset_code: str = Field(max_length=50, unique=True)
    name: str = Field(max_length=120)
    status: str = Field(default="available", max_length=20)
    condition: str = Field(max_length=100)
    daily_rate: Decimal = Field(sa_column=Column(Numeric(10, 2), nullable=False))
    # Deposit amount remains an OPEN decision (PLAN.md OD-10); nullable until agreed.
    default_deposit: Decimal | None = Field(
        default=None, sa_column=Column(Numeric(12, 2), nullable=True)
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class ToolRental(SQLModel, table=True):
    __tablename__ = "tool_rentals"
    __table_args__ = (
        CheckConstraint(
            "status IN ('issued', 'overdue', 'returned', 'closed', 'disputed')",
            name="ck_tool_rentals_status",
        ),
        CheckConstraint("deposit_amount >= 0", name="ck_tool_rentals_deposit"),
        CheckConstraint("late_days >= 0", name="ck_tool_rentals_late_days"),
        CheckConstraint("late_charge >= 0", name="ck_tool_rentals_late_charge"),
        CheckConstraint("damage_charge >= 0", name="ck_tool_rentals_damage_charge"),
        CheckConstraint("refund_due >= 0", name="ck_tool_rentals_refund_due"),
        CheckConstraint("refund_paid >= 0", name="ck_tool_rentals_refund_paid"),
        CheckConstraint(
            "returned_at IS NULL OR returned_at >= issued_at",
            name="ck_tool_rentals_valid_return",
        ),
        Index("ix_tool_rentals_tool_status_expected", "tool_id", "status", "expected_return_at"),
        # DB-backed invariant: a tool cannot have two active rentals at the same time.
        Index(
            "uq_tool_rentals_active_tool",
            "tool_id",
            unique=True,
            postgresql_where=text("status IN ('issued', 'overdue')"),
        ),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tool_id: uuid.UUID = Field(foreign_key="tools.id", ondelete="RESTRICT")
    farmer_id: uuid.UUID = Field(foreign_key="farmers.id", ondelete="RESTRICT")
    issued_by_user_id: uuid.UUID = Field(foreign_key="users.id", ondelete="RESTRICT")
    issued_at: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False))
    expected_return_at: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False))
    returned_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    checkout_condition: str = Field(max_length=100)
    return_condition: str | None = Field(default=None, max_length=100)
    deposit_amount: Decimal = Field(sa_column=Column(Numeric(12, 2), nullable=False))
    late_days: int = Field(default=0)
    late_charge: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(12, 2), nullable=False))
    damage_charge: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(12, 2), nullable=False))
    # Server-calculated: max(deposit_amount - late_charge - damage_charge, 0).
    refund_due: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(12, 2), nullable=False))
    refund_paid: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(12, 2), nullable=False))
    status: str = Field(default="issued", max_length=20)
    notes: str | None = Field(default=None, sa_column=Column(Text, nullable=True))


class ToolCharge(SQLModel, table=True):
    """Optional detailed charge ledger for tool rentals (rental/late/damage/deposit/refund)."""

    __tablename__ = "tool_charges"
    __table_args__ = (
        CheckConstraint(
            "charge_type IN ('rental', 'late', 'damage', 'deposit', 'refund')",
            name="ck_tool_charges_charge_type",
        ),
        CheckConstraint("amount >= 0", name="ck_tool_charges_amount"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tool_rental_id: uuid.UUID = Field(foreign_key="tool_rentals.id", ondelete="RESTRICT", index=True)
    charge_type: str = Field(max_length=20)
    amount: Decimal = Field(sa_column=Column(Numeric(12, 2), nullable=False))
    description: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
