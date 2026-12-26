from datetime import datetime, timezone
from enum import Enum

from sqlmodel import Field, SQLModel


class MachineStatus(str, Enum):
    available = "available"
    booked = "booked"
    maintenance = "maintenance"
    retired = "retired"


class Machine(SQLModel, table=True):
    __tablename__ = "machines"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(max_length=120, index=True)
    model_number: str | None = Field(default=None, max_length=100)
    registration_number: str = Field(unique=True, index=True, max_length=50)
    service_id: int = Field(foreign_key="rental_services.id", index=True)
    status: MachineStatus = Field(default=MachineStatus.available, index=True)
    hourly_rate: float | None = Field(default=None, gt=0)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))