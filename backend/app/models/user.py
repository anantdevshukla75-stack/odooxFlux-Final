import uuid
from datetime import datetime, timezone
from enum import Enum

from sqlalchemy import CheckConstraint, Column, DateTime
from sqlmodel import Field, SQLModel


class UserRole(str, Enum):
    ADMIN = "admin"
    MANAGER = "manager"
    OPERATOR = "operator"
    MECHANIC = "mechanic"


class User(SQLModel, table=True):
    __tablename__ = "users"
    __table_args__ = (
        # Database-level enforcement of allowed roles (app checks alone are insufficient).
        CheckConstraint(
            "role IN ('admin', 'manager', 'operator', 'mechanic')",
            name="ck_users_role",
        ),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    full_name: str = Field(max_length=200)
    phone: str = Field(max_length=20, index=True, unique=True)
    email: str | None = Field(default=None, max_length=255, unique=True)
    password_hash: str
    role: str = Field(max_length=20)
    # FK to operators.id will be added in a later migration when the operators table exists.
    operator_id: uuid.UUID | None = Field(default=None, foreign_key=None)
    is_active: bool = Field(default=True)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
