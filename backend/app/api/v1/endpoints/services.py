import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.api.deps import get_current_user, require_roles
from app.core.errors import ApiError
from app.db.session import get_session
from app.models.service import RentalService
from app.models.user import User, UserRole
from app.schemas.common import Page, PaginationDep
from app.schemas.service import ServiceCreate, ServiceRead, ServiceUpdate

router = APIRouter()


def _get_service_or_404(session: Session, service_id: uuid.UUID) -> RentalService:
    service = session.get(RentalService, service_id)
    if service is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="SERVICE_NOT_FOUND",
            message=f"Rental service {service_id} does not exist.",
        )
    return service


def _already_exists_error(name: str) -> ApiError:
    return ApiError(
        status_code=status.HTTP_409_CONFLICT,
        code="SERVICE_ALREADY_EXISTS",
        message=f"A rental service named '{name}' already exists.",
    )


@router.get("", response_model=Page[ServiceRead])
def list_services(
    pagination: PaginationDep,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """List services and rates (any authenticated user)."""
    total = session.exec(select(func.count()).select_from(RentalService)).one()
    services = session.exec(
        select(RentalService)
        .order_by(RentalService.name)
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[ServiceRead](
        items=[ServiceRead.model_validate(s) for s in services],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post("", response_model=ServiceRead, status_code=status.HTTP_201_CREATED)
def create_service(
    payload: ServiceCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
):
    """Create a rental service (admin only)."""
    existing = session.exec(
        select(RentalService).where(RentalService.name == payload.name)
    ).first()
    if existing is not None:
        raise _already_exists_error(payload.name)

    service = RentalService(
        name=payload.name,
        description=payload.description,
        billing_unit=payload.billing_unit,
        base_rate=payload.base_rate,
        is_active=payload.is_active,
        requires_machine=payload.requires_machine,
        requires_operator=payload.requires_operator,
    )
    session.add(service)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise _already_exists_error(payload.name) from None
    session.refresh(service)
    return service


@router.patch("/{service_id}", response_model=ServiceRead)
def update_service(
    service_id: uuid.UUID,
    payload: ServiceUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
):
    """Update rate/details (admin only). Safe for history: bookings snapshot
    the agreed rate at confirmation, so changing base_rate here never
    rewrites past bookings or invoices."""
    service = _get_service_or_404(session, service_id)

    changes = payload.model_dump(exclude_unset=True)
    if "name" in changes and changes["name"] != service.name:
        existing = session.exec(
            select(RentalService).where(RentalService.name == changes["name"])
        ).first()
        if existing is not None:
            raise _already_exists_error(changes["name"])

    if changes:
        for key, value in changes.items():
            setattr(service, key, value)
        service.updated_at = datetime.now(timezone.utc)
        session.add(service)
        try:
            session.commit()
        except IntegrityError:
            session.rollback()
            raise _already_exists_error(changes.get("name", service.name)) from None
        session.refresh(service)
    return service
