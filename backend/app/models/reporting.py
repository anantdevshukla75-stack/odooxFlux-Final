import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, Column, Date, DateTime, Index, Numeric, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class OperatorPayRecord(SQLModel, table=True):
    __tablename__ = "operator_pay_records"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'approved', 'paid')",
            name="ck_operator_pay_records_status",
        ),
        CheckConstraint("period_end >= period_start", name="ck_operator_pay_records_period"),
        CheckConstraint("hours_worked >= 0", name="ck_operator_pay_records_hours"),
        CheckConstraint("rate_per_hour >= 0", name="ck_operator_pay_records_rate"),
        CheckConstraint("amount >= 0", name="ck_operator_pay_records_amount"),
        Index("ix_operator_pay_records_operator_period", "operator_id", "period_start"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    operator_id: uuid.UUID = Field(foreign_key="operators.id", ondelete="RESTRICT")
    job_id: uuid.UUID | None = Field(
        default=None, foreign_key="jobs.id", ondelete="RESTRICT"
    )
    period_start: date = Field(sa_column=Column(Date, nullable=False))
    period_end: date = Field(sa_column=Column(Date, nullable=False))
    hours_worked: Decimal = Field(sa_column=Column(Numeric(10, 2), nullable=False))
    rate_per_hour: Decimal = Field(sa_column=Column(Numeric(10, 2), nullable=False))
    amount: Decimal = Field(sa_column=Column(Numeric(12, 2), nullable=False))
    status: str = Field(default="pending", max_length=20)
    paid_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True), nullable=True)
    )


class SubsidyClaim(SQLModel, table=True):
    __tablename__ = "subsidy_claims"
    __table_args__ = (
        CheckConstraint(
            "status IN ('planned', 'documents_pending', 'submitted', 'approved', "
            "'rejected', 'received')",
            name="ck_subsidy_claims_status",
        ),
        CheckConstraint("purchase_amount >= 0", name="ck_subsidy_claims_purchase_amount"),
        CheckConstraint(
            "expected_subsidy_percent >= 0 AND expected_subsidy_percent <= 100",
            name="ck_subsidy_claims_percent_range",
        ),
        CheckConstraint("expected_amount >= 0", name="ck_subsidy_claims_expected_amount"),
        CheckConstraint(
            "received_amount IS NULL OR received_amount >= 0",
            name="ck_subsidy_claims_received_amount",
        ),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    machine_id: uuid.UUID = Field(foreign_key="machines.id", ondelete="RESTRICT")
    scheme_name: str = Field(max_length=200)
    purchase_amount: Decimal = Field(sa_column=Column(Numeric(12, 2), nullable=False))
    expected_subsidy_percent: Decimal = Field(sa_column=Column(Numeric(5, 2), nullable=False))
    # Calculated from purchase_amount * expected_subsidy_percent / 100 on the backend.
    expected_amount: Decimal = Field(sa_column=Column(Numeric(12, 2), nullable=False))
    claimed_at: date | None = Field(default=None, sa_column=Column(Date, nullable=True))
    status: str = Field(default="planned", max_length=30)
    received_amount: Decimal | None = Field(
        default=None, sa_column=Column(Numeric(12, 2), nullable=True)
    )
    notes: str | None = Field(default=None, sa_column=Column(Text, nullable=True))


class AuditLog(SQLModel, table=True):
    __tablename__ = "audit_logs"
    __table_args__ = (
        CheckConstraint(
            "action IN ('create', 'update', 'status_change', 'payment', 'override')",
            name="ck_audit_logs_action",
        ),
        Index("ix_audit_logs_entity", "entity_type", "entity_id"),
        Index("ix_audit_logs_actor_created_at", "actor_user_id", "created_at"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    actor_user_id: uuid.UUID | None = Field(
        default=None, foreign_key="users.id", ondelete="RESTRICT"
    )
    entity_type: str = Field(max_length=60)
    entity_id: uuid.UUID
    action: str = Field(max_length=30)
    # JSONB snapshots must never include secrets, password hashes or JWTs.
    before_data: dict | None = Field(
        default=None, sa_column=Column(JSONB(none_as_null=True), nullable=True)
    )
    after_data: dict | None = Field(
        default=None, sa_column=Column(JSONB(none_as_null=True), nullable=True)
    )
    # Required for sensitive overrides (enforced in service/API layer).
    reason: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
