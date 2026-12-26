import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Text
from sqlmodel import Field, SQLModel


class Farmer(SQLModel, table=True):
    __tablename__ = "farmers"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    full_name: str = Field(max_length=200)
    # Phone uniqueness is intentionally not enforced: family members may share a phone (OPEN in PLAN.md).
    phone: str = Field(max_length=20, index=True)
    alternate_phone: str | None = Field(default=None, max_length=20)
    village_id: uuid.UUID = Field(
        foreign_key="villages.id", ondelete="RESTRICT", index=True
    )
    address: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    preferred_language: str = Field(default="hi", max_length=10)
    notes: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
