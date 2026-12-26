import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, Column, DateTime, Numeric, Text
from sqlmodel import Field, SQLModel


class FarmerField(SQLModel, table=True):
    """A farmer's field; table name is `fields` per PLAN.md."""

    __tablename__ = "fields"
    __table_args__ = (
        CheckConstraint("area_acres > 0", name="ck_fields_area_acres_positive"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    farmer_id: uuid.UUID = Field(
        foreign_key="farmers.id", ondelete="RESTRICT", index=True
    )
    village_id: uuid.UUID = Field(
        foreign_key="villages.id", ondelete="RESTRICT", index=True
    )
    name: str = Field(max_length=120)
    area_acres: Decimal = Field(sa_column=Column(Numeric(10, 3), nullable=False))
    location_note: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    latitude: Decimal | None = Field(default=None, sa_column=Column(Numeric(9, 6), nullable=True))
    longitude: Decimal | None = Field(default=None, sa_column=Column(Numeric(9, 6), nullable=True))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
