import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, Column, DateTime, Index, Numeric, Text
from sqlmodel import Field, SQLModel


class MaintenanceRecord(SQLModel, table=True):
    __tablename__ = "maintenance_records"
    __table_args__ = (
        CheckConstraint(
            "service_type IN ('preventive', 'repair')",
            name="ck_maintenance_records_service_type",
        ),
        CheckConstraint("meter_hours_at_service >= 0", name="ck_maintenance_records_meter"),
        CheckConstraint(
            "next_service_due_hours IS NULL OR next_service_due_hours >= 0",
            name="ck_maintenance_records_next_due",
        ),
        CheckConstraint("cost_amount >= 0", name="ck_maintenance_records_cost"),
        Index(
            "ix_maintenance_records_machine_meter",
            "machine_id",
            "meter_hours_at_service",
        ),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    machine_id: uuid.UUID = Field(foreign_key="machines.id", ondelete="RESTRICT")
    service_type: str = Field(max_length=20)
    performed_at: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False))
    meter_hours_at_service: Decimal = Field(
        sa_column=Column(Numeric(12, 2), nullable=False)
    )
    next_service_due_hours: Decimal | None = Field(
        default=None, sa_column=Column(Numeric(12, 2), nullable=True)
    )
    cost_amount: Decimal = Field(sa_column=Column(Numeric(12, 2), nullable=False))
    mechanic_notes: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    performed_by_user_id: uuid.UUID | None = Field(
        default=None, foreign_key="users.id", ondelete="RESTRICT"
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class Breakdown(SQLModel, table=True):
    __tablename__ = "breakdowns"
    __table_args__ = (
        CheckConstraint(
            "severity IN ('low', 'medium', 'high', 'critical')",
            name="ck_breakdowns_severity",
        ),
        CheckConstraint(
            "status IN ('open', 'in_repair', 'resolved', 'closed')",
            name="ck_breakdowns_status",
        ),
        CheckConstraint(
            "resolved_at IS NULL OR resolved_at >= reported_at",
            name="ck_breakdowns_valid_resolution",
        ),
        Index("ix_breakdowns_machine_status", "machine_id", "status"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    machine_id: uuid.UUID = Field(foreign_key="machines.id", ondelete="RESTRICT")
    job_id: uuid.UUID | None = Field(
        default=None, foreign_key="jobs.id", ondelete="RESTRICT"
    )
    reported_at: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False))
    description: str = Field(sa_column=Column(Text, nullable=False))
    severity: str = Field(max_length=20)
    status: str = Field(default="open", max_length=20)
    assigned_mechanic_user_id: uuid.UUID | None = Field(
        default=None, foreign_key="users.id", ondelete="RESTRICT"
    )
    resolved_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    resolution_notes: str | None = Field(default=None, sa_column=Column(Text, nullable=True))


class SparePart(SQLModel, table=True):
    __tablename__ = "spare_parts"
    __table_args__ = (
        CheckConstraint("quantity_on_hand >= 0", name="ck_spare_parts_quantity"),
        CheckConstraint("reorder_level >= 0", name="ck_spare_parts_reorder_level"),
        CheckConstraint("unit_cost >= 0", name="ck_spare_parts_unit_cost"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    sku: str = Field(max_length=60, unique=True)
    name: str = Field(max_length=120)
    quantity_on_hand: Decimal = Field(
        default=Decimal("0"), sa_column=Column(Numeric(10, 2), nullable=False)
    )
    reorder_level: Decimal = Field(
        default=Decimal("0"), sa_column=Column(Numeric(10, 2), nullable=False)
    )
    unit: str = Field(max_length=30)
    unit_cost: Decimal = Field(sa_column=Column(Numeric(12, 2), nullable=False))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


class SparePartUsage(SQLModel, table=True):
    __tablename__ = "spare_part_usage"
    __table_args__ = (
        CheckConstraint("quantity_used > 0", name="ck_spare_part_usage_quantity"),
        CheckConstraint("unit_cost_snapshot >= 0", name="ck_spare_part_usage_unit_cost"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    breakdown_id: uuid.UUID = Field(foreign_key="breakdowns.id", ondelete="RESTRICT")
    spare_part_id: uuid.UUID = Field(foreign_key="spare_parts.id", ondelete="RESTRICT")
    quantity_used: Decimal = Field(sa_column=Column(Numeric(10, 2), nullable=False))
    unit_cost_snapshot: Decimal = Field(sa_column=Column(Numeric(12, 2), nullable=False))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
