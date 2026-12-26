import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, UniqueConstraint
from sqlmodel import Field, SQLModel


class Village(SQLModel, table=True):
    __tablename__ = "villages"
    __table_args__ = (
        UniqueConstraint("name", "district", "state", name="uq_villages_name_district_state"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    name: str = Field(max_length=120)
    district: str = Field(default="Indore", max_length=120)
    state: str = Field(default="Madhya Pradesh", max_length=120)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
