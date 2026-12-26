import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, Column, DateTime, Numeric
from sqlmodel import Field, SQLModel


class Machine(SQLModel, table=True):
    __tablename__ = "machines"
    __table_args__ = (
        CheckConstraint(
            "machine_type IN ('tractor', 'seed_drill', 'combine_harvester', 'straw_reaper')",
            name="ck_machines_machine_type",
        ),
        CheckConstraint(
            "status IN ('available', 'reserved', 'in_use', 'maintenance', 'breakdown', 'inactive')",
            name="ck_machines_status",
        ),
        CheckConstraint("current_meter_hours >= 0", name="ck_machines_meter_non_negative"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    asset_code: str = Field(max_length=50, unique=True)
    name: str = Field(max_length=120)
    machine_type: str = Field(max_length=30)
    # Baseline single-service compatibility; OD-04 (many-to-many) remains an OPEN decision.
    compatible_service_id: uuid.UUID | None = Field(
        default=None, foreign_key="rental_services.id", ondelete="RESTRICT"
    )
    make_model: str | None = Field(default=None, max_length=120)
    current_meter_hours: Decimal = Field(
        default=Decimal("0"),
        sa_column=Column(Numeric(12, 2), nullable=False, server_default="0"),
    )
    status: str = Field(default="available", max_length=20, index=True)
    next_service_due_hours: Decimal | None = Field(
        default=None, sa_column=Column(Numeric(12, 2), nullable=True)
    )
    village_id: uuid.UUID | None = Field(
        default=None, foreign_key="villages.id", ondelete="RESTRICT", index=True
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class Operator(SQLModel, table=True):
    __tablename__ = "operators"
    __table_args__ = (
        CheckConstraint(
            "status IN ('available', 'assigned', 'off_duty', 'inactive')",
            name="ck_operators_status",
        ),
        CheckConstraint("hourly_rate >= 0", name="ck_operators_hourly_rate_non_negative"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    full_name: str = Field(max_length=200)
    phone: str | None = Field(default=None, max_length=20)
    status: str = Field(default="available", max_length=20)
    hourly_rate: Decimal | None = Field(
        default=None, sa_column=Column(Numeric(10, 2), nullable=True)
    )
    home_village_id: uuid.UUID | None = Field(
        default=None, foreign_key="villages.id", ondelete="RESTRICT"
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
