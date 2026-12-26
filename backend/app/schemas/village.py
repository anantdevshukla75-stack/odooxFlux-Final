import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class VillageCreate(BaseModel):
    name: str = Field(max_length=120)
    district: str = Field(default="Indore", max_length=120)
    state: str = Field(default="Madhya Pradesh", max_length=120)


class VillageRead(BaseModel):
    id: uuid.UUID
    name: str
    district: str
    state: str
    created_at: datetime

    model_config = {"from_attributes": True}
