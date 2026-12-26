from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class Operator(SQLModel, table=True):
    __tablename__ = "operators"

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", unique=True, index=True)
    license_number: str | None = Field(default=None, max_length=60)
    assigned_village_id: int | None = Field(default=None, foreign_key="villages.id", index=True)
    is_available: bool = Field(default=True, index=True)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))