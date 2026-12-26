import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, Column, DateTime, Numeric, Text
from sqlmodel import Field, SQLModel


class RentalService(SQLModel, table=True):
    __tablename__ = "rental_services"
    __table_args__ = (
        CheckConstraint(
            "billing_unit IN ('hour', 'acre', 'day')",
            name="ck_rental_services_billing_unit",
        ),
        CheckConstraint("base_rate >= 0", name="ck_rental_services_base_rate_non_negative"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    name: str = Field(max_length=120, unique=True)
    description: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    billing_unit: str = Field(max_length=10)
    base_rate: Decimal = Field(sa_column=Column(Numeric(12, 2), nullable=False))
    is_active: bool = Field(default=True)
    requires_machine: bool = Field(default=True)
    requires_operator: bool = Field(default=True)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
