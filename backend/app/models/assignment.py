import uuid
from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, Column, DateTime, Index, text
from sqlmodel import Field, SQLModel


class MachineAssignment(SQLModel, table=True):
    __tablename__ = "machine_assignments"
    __table_args__ = (
        CheckConstraint(
            "status IN ('scheduled', 'started', 'completed', 'cancelled')",
            name="ck_machine_assignments_status",
        ),
        CheckConstraint("end_at > start_at", name="ck_machine_assignments_valid_window"),
        CheckConstraint("buffer_before_minutes >= 0", name="ck_machine_assignments_buffer_before"),
        CheckConstraint("buffer_after_minutes >= 0", name="ck_machine_assignments_buffer_after"),
        Index(
            "ix_machine_assignments_machine_window",
            "machine_id",
            "start_at",
            "end_at",
        ),
        Index(
            "ix_machine_assignments_operator_window",
            "operator_id",
            "start_at",
            "end_at",
        ),
        # One ACTIVE allocation per booking; a cancelled assignment frees the
        # booking for reallocation (PLAN.md: "one active allocation per booking").
        Index(
            "uq_machine_assignments_active_booking",
            "booking_id",
            unique=True,
            postgresql_where=text("status IN ('scheduled', 'started')"),
        ),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    booking_id: uuid.UUID = Field(foreign_key="bookings.id", ondelete="RESTRICT")
    machine_id: uuid.UUID = Field(foreign_key="machines.id", ondelete="RESTRICT")
    operator_id: uuid.UUID = Field(foreign_key="operators.id", ondelete="RESTRICT")
    start_at: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False))
    end_at: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False))
    buffer_before_minutes: int = Field(default=0)
    buffer_after_minutes: int = Field(default=0)
    origin_village_id: uuid.UUID | None = Field(
        default=None, foreign_key="villages.id", ondelete="RESTRICT"
    )
    destination_village_id: uuid.UUID | None = Field(
        default=None, foreign_key="villages.id", ondelete="RESTRICT"
    )
    status: str = Field(default="scheduled", max_length=20)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
