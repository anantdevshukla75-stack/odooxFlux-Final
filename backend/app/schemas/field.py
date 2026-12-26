import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field

from app.schemas.common import DecimalAsNumber


class FieldCreate(BaseModel):
    name: str = Field(max_length=120)
    village_id: uuid.UUID
    area_acres: Decimal = Field(gt=0, max_digits=10, decimal_places=3)
    location_note: str | None = None
    latitude: Decimal | None = Field(default=None, max_digits=9, decimal_places=6)
    longitude: Decimal | None = Field(default=None, max_digits=9, decimal_places=6)


class FieldUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    village_id: uuid.UUID | None = None
    area_acres: Decimal | None = Field(
        default=None, gt=0, max_digits=10, decimal_places=3
    )
    location_note: str | None = None
    latitude: Decimal | None = Field(default=None, max_digits=9, decimal_places=6)
    longitude: Decimal | None = Field(default=None, max_digits=9, decimal_places=6)


class FieldRead(BaseModel):
    id: uuid.UUID
    farmer_id: uuid.UUID
    village_id: uuid.UUID
    name: str
    area_acres: DecimalAsNumber
    location_note: str | None
    latitude: DecimalAsNumber | None
    longitude: DecimalAsNumber | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
