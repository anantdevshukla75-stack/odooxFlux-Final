import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, Column, DateTime, Index, Numeric, Text
from sqlmodel import Field, SQLModel


class Booking(SQLModel, table=True):
    __tablename__ = "bookings"
    __table_args__ = (
        CheckConstraint(
            "request_source IN ('call', 'missed_call', 'whatsapp', 'walk_in', 'group', 'other')",
            name="ck_bookings_request_source",
        ),
        CheckConstraint(
            "status IN ('requested', 'queued', 'confirmed', 'allocated', "
            "'in_progress', 'completed', 'cancelled', 'rejected')",
            name="ck_bookings_status",
        ),
        CheckConstraint(
            "requested_quantity IS NULL OR requested_quantity > 0",
            name="ck_bookings_requested_quantity_positive",
        ),
        CheckConstraint(
            "area_acres_snapshot IS NULL OR area_acres_snapshot > 0",
            name="ck_bookings_area_acres_snapshot_positive",
        ),
        CheckConstraint("agreed_rate IS NULL OR agreed_rate >= 0", name="ck_bookings_agreed_rate"),
        # Lower priority number = earlier (documented queue semantics).
        CheckConstraint("priority >= 0", name="ck_bookings_priority_non_negative"),
        Index("ix_bookings_status_requested_start_at", "status", "requested_start_at"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    booking_code: str = Field(max_length=50, unique=True)
    farmer_id: uuid.UUID = Field(foreign_key="farmers.id", ondelete="RESTRICT", index=True)
    field_id: uuid.UUID = Field(foreign_key="fields.id", ondelete="RESTRICT")
    rental_service_id: uuid.UUID = Field(
        foreign_key="rental_services.id", ondelete="RESTRICT"
    )
    requested_by_user_id: uuid.UUID | None = Field(
        default=None, foreign_key="users.id", ondelete="RESTRICT"
    )
    request_source: str = Field(max_length=20)
    crop: str = Field(max_length=60)
    requested_start_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    requested_end_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    # In the service's billing unit (hour/acre/day); nullable until known.
    requested_quantity: Decimal | None = Field(
        default=None, sa_column=Column(Numeric(12, 3), nullable=True)
    )
    area_acres_snapshot: Decimal | None = Field(
        default=None, sa_column=Column(Numeric(10, 3), nullable=True)
    )
    priority: int = Field(default=0)
    # Derived/maintained by service; never treat a stale value as queue truth.
    queue_position: int | None = Field(default=None)
    group_name: str | None = Field(default=None, max_length=120)
    agreed_rate: Decimal | None = Field(
        default=None, sa_column=Column(Numeric(12, 2), nullable=True)
    )
    status: str = Field(default="requested", max_length=20)
    notes: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
