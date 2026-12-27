import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field


class FarmerCreate(BaseModel):
    full_name: str = Field(max_length=200)
    phone: str = Field(max_length=20)
    village_id: uuid.UUID
    alternate_phone: str | None = Field(default=None, max_length=20)
    address: str | None = None
    preferred_language: str = Field(default="hi", max_length=10)
    notes: str | None = None


class FarmerUpdate(BaseModel):
    full_name: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=20)
    village_id: uuid.UUID | None = None
    alternate_phone: str | None = Field(default=None, max_length=20)
    address: str | None = None
    preferred_language: str | None = Field(default=None, max_length=10)
    notes: str | None = None


class FarmerRead(BaseModel):
    id: uuid.UUID
    full_name: str
    phone: str
    alternate_phone: str | None
    village_id: uuid.UUID
    village_name: str = ""
    address: str | None
    preferred_language: str
    notes: str | None
    total_acres: Decimal | None = None
    outstanding_balance: Decimal | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
