import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, Column, DateTime, Index, Numeric, Text
from sqlmodel import Field, SQLModel


class Job(SQLModel, table=True):
    __tablename__ = "jobs"
    __table_args__ = (
        CheckConstraint(
            "status IN ('not_started', 'in_progress', 'awaiting_confirmation', "
            "'completed', 'disputed')",
            name="ck_jobs_status",
        ),
        CheckConstraint(
            "ended_at IS NULL OR started_at IS NULL OR ended_at >= started_at",
            name="ck_jobs_valid_time_window",
        ),
        CheckConstraint(
            "end_meter_hours IS NULL OR start_meter_hours IS NULL "
            "OR end_meter_hours >= start_meter_hours",
            name="ck_jobs_end_meter_not_below_start",
        ),
        CheckConstraint("actual_area_acres IS NULL OR actual_area_acres >= 0", name="ck_jobs_area"),
        CheckConstraint(
            "billable_quantity IS NULL OR billable_quantity >= 0",
            name="ck_jobs_billable_quantity",
        ),
        CheckConstraint("non_billable_minutes >= 0", name="ck_jobs_non_billable_minutes"),
        Index("ix_jobs_machine_started_at", "machine_id", "started_at"),
        Index("ix_jobs_operator_started_at", "operator_id", "started_at"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    booking_id: uuid.UUID = Field(foreign_key="bookings.id", ondelete="RESTRICT", unique=True)
    machine_id: uuid.UUID = Field(foreign_key="machines.id", ondelete="RESTRICT")
    operator_id: uuid.UUID = Field(foreign_key="operators.id", ondelete="RESTRICT")
    started_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    ended_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    start_meter_hours: Decimal | None = Field(
        default=None, sa_column=Column(Numeric(12, 2), nullable=True)
    )
    end_meter_hours: Decimal | None = Field(
        default=None, sa_column=Column(Numeric(12, 2), nullable=True)
    )
    actual_area_acres: Decimal | None = Field(
        default=None, sa_column=Column(Numeric(10, 3), nullable=True)
    )
    billable_quantity: Decimal | None = Field(
        default=None, sa_column=Column(Numeric(12, 3), nullable=True)
    )
    non_billable_minutes: int = Field(default=0)
    # Object storage key/URL only; large binaries are never stored in PostgreSQL.
    completion_photo_key: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    operator_notes: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    farmer_confirmed: bool = Field(default=False)
    farmer_confirmed_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    farmer_confirmation_method: str | None = Field(default=None, max_length=40)
    status: str = Field(default="not_started", max_length=30)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
