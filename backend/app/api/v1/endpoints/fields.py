import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, status
from sqlalchemy import func
from sqlmodel import Session, select

from app.api.deps import get_current_user, require_roles
from app.api.v1.endpoints.farmers import _get_farmer_or_404, _get_village_or_422
from app.core.errors import ApiError
from app.db.session import get_session
from app.models.field import FarmerField
from app.models.user import User, UserRole
from app.schemas.common import Page, PaginationDep
from app.schemas.field import FieldCreate, FieldRead, FieldUpdate

router = APIRouter()


def _get_field_or_404(session: Session, field_id: uuid.UUID) -> FarmerField:
    field = session.get(FarmerField, field_id)
    if field is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="FIELD_NOT_FOUND",
            message=f"Field {field_id} does not exist.",
        )
    return field


@router.get("/farmers/{farmer_id}/fields", response_model=Page[FieldRead])
def list_farmer_fields(
    farmer_id: uuid.UUID,
    pagination: PaginationDep,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """List one farmer's fields (any authenticated staff user)."""
    _get_farmer_or_404(session, farmer_id)

    total = session.exec(
        select(func.count())
        .select_from(FarmerField)
        .where(FarmerField.farmer_id == farmer_id)
    ).one()
    fields = session.exec(
        select(FarmerField)
        .where(FarmerField.farmer_id == farmer_id)
        .order_by(FarmerField.name)
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[FieldRead](
        items=[FieldRead.model_validate(f) for f in fields],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post(
    "/farmers/{farmer_id}/fields",
    response_model=FieldRead,
    status_code=status.HTTP_201_CREATED,
)
def create_field(
    farmer_id: uuid.UUID,
    payload: FieldCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Create a field for a farmer (admin/manager). Area must be positive acres."""
    _get_farmer_or_404(session, farmer_id)
    _get_village_or_422(session, payload.village_id)

    field = FarmerField(
        farmer_id=farmer_id,
        village_id=payload.village_id,
        name=payload.name,
        area_acres=payload.area_acres,
        location_note=payload.location_note,
        latitude=payload.latitude,
        longitude=payload.longitude,
    )
    session.add(field)
    session.commit()
    session.refresh(field)
    return field


@router.patch("/fields/{field_id}", response_model=FieldRead)
def update_field(
    field_id: uuid.UUID,
    payload: FieldUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Partial update; only provided fields change. Ownership (farmer_id) is
    not movable through this endpoint."""
    field = _get_field_or_404(session, field_id)

    changes = payload.model_dump(exclude_unset=True)
    if "village_id" in changes and changes["village_id"] != field.village_id:
        _get_village_or_422(session, changes["village_id"])

    if changes:
        for key, value in changes.items():
            setattr(field, key, value)
        field.updated_at = datetime.now(timezone.utc)
        session.add(field)
        session.commit()
        session.refresh(field)
    return field
