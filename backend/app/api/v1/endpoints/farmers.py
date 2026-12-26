import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func, or_
from sqlmodel import Session, select

from app.api.deps import get_current_user, require_roles
from app.core.errors import ApiError
from app.db.session import get_session
from app.models.farmer import Farmer
from app.models.user import User, UserRole
from app.models.village import Village
from app.schemas.common import Page, PaginationDep
from app.schemas.farmer import FarmerCreate, FarmerRead, FarmerUpdate

router = APIRouter()


def _get_farmer_or_404(session: Session, farmer_id: uuid.UUID) -> Farmer:
    farmer = session.get(Farmer, farmer_id)
    if farmer is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="FARMER_NOT_FOUND",
            message=f"Farmer {farmer_id} does not exist.",
        )
    return farmer


def _get_village_or_422(session: Session, village_id: uuid.UUID) -> Village:
    village = session.get(Village, village_id)
    if village is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="VILLAGE_NOT_FOUND",
            message=f"Village {village_id} does not exist.",
        )
    return village


@router.get("", response_model=Page[FarmerRead])
def list_farmers(
    pagination: PaginationDep,
    search: str = Query("", max_length=100, description="Match name or phone (partial)."),
    village_id: uuid.UUID | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """List/search farmers (any authenticated staff user)."""
    conditions = []
    if search:
        term = f"%{search}%"
        conditions.append(or_(Farmer.full_name.ilike(term), Farmer.phone.ilike(term)))
    if village_id is not None:
        conditions.append(Farmer.village_id == village_id)

    total = session.exec(
        select(func.count()).select_from(Farmer).where(*conditions)
    ).one()
    farmers = session.exec(
        select(Farmer)
        .where(*conditions)
        .order_by(Farmer.full_name)
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[FarmerRead](
        items=[FarmerRead.model_validate(f) for f in farmers],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post("", response_model=FarmerRead, status_code=status.HTTP_201_CREATED)
def create_farmer(
    payload: FarmerCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Create a farmer (admin/manager). Phone is intentionally not unique
    (family members may share a phone - PLAN.md open decision)."""
    _get_village_or_422(session, payload.village_id)

    farmer = Farmer(
        full_name=payload.full_name,
        phone=payload.phone,
        village_id=payload.village_id,
        alternate_phone=payload.alternate_phone,
        address=payload.address,
        preferred_language=payload.preferred_language,
        notes=payload.notes,
    )
    session.add(farmer)
    session.commit()
    session.refresh(farmer)
    return farmer


@router.get("/{farmer_id}", response_model=FarmerRead)
def get_farmer(
    farmer_id: uuid.UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    return _get_farmer_or_404(session, farmer_id)


@router.patch("/{farmer_id}", response_model=FarmerRead)
def update_farmer(
    farmer_id: uuid.UUID,
    payload: FarmerUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Partial update; only provided fields change (null clears a field)."""
    farmer = _get_farmer_or_404(session, farmer_id)

    changes = payload.model_dump(exclude_unset=True)
    if "village_id" in changes and changes["village_id"] != farmer.village_id:
        _get_village_or_422(session, changes["village_id"])

    if changes:
        for key, value in changes.items():
            setattr(farmer, key, value)
        farmer.updated_at = datetime.now(timezone.utc)
        session.add(farmer)
        session.commit()
        session.refresh(farmer)
    return farmer
