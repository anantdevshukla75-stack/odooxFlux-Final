from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class RentalService(SQLModel, table=True):
    __tablename__ = "rental_services"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(max_length=120, unique=True, index=True)
    description: str | None = Field(default=None, max_length=255)
    rate_per_acre: float = Field(gt=0)
    unit: str = Field(default="acre", max_length=30)
    is_active: bool = Field(default=True)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))