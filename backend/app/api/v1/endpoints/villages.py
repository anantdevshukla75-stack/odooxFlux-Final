from fastapi import APIRouter, Depends, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.api.deps import get_current_user, require_roles
from app.core.errors import ApiError
from app.db.session import get_session
from app.models.user import User, UserRole
from app.models.village import Village
from app.schemas.common import Page, PaginationDep
from app.schemas.village import VillageCreate, VillageRead

router = APIRouter()


@router.get("", response_model=Page[VillageRead])
def list_villages(
    pagination: PaginationDep,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """List villages (any authenticated staff user)."""
    total = session.exec(select(func.count()).select_from(Village)).one()
    villages = session.exec(
        select(Village)
        .order_by(Village.name)
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[VillageRead](
        items=[VillageRead.model_validate(v) for v in villages],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post("", response_model=VillageRead, status_code=status.HTTP_201_CREATED)
def create_village(
    payload: VillageCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Create a village (admin/manager). 409 if it already exists."""
    existing = session.exec(
        select(Village).where(
            Village.name == payload.name,
            Village.district == payload.district,
            Village.state == payload.state,
        )
    ).first()
    if existing is not None:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="VILLAGE_ALREADY_EXISTS",
            message=(
                f"Village '{payload.name}' already exists in "
                f"{payload.district}, {payload.state}."
            ),
        )

    village = Village(
        name=payload.name,
        district=payload.district,
        state=payload.state,
    )
    session.add(village)
    try:
        session.commit()
    # The DB unique constraint is the real guard; this catches races the
    # pre-check above can miss.
    except IntegrityError:
        session.rollback()
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="VILLAGE_ALREADY_EXISTS",
            message=(
                f"Village '{payload.name}' already exists in "
                f"{payload.district}, {payload.state}."
            ),
        ) from None
    session.refresh(village)
    return village
