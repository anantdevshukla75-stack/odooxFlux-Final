import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func
from sqlmodel import Session, select

from app.api.deps import get_current_user, require_roles
from app.db.session import get_session
from app.models.booking import Booking
from app.models.farmer import Farmer
from app.models.field import FarmerField
from app.models.service import RentalService
from app.models.user import User, UserRole
from app.models.village import Village
from app.schemas.booking import (
    ACTIVE_BOOKING_STATUSES,
    BookingCreate,
    BookingRead,
    BookingStatusChange,
    BookingUpdate,
    QueueItemRead,
)
from app.schemas.common import Page, PaginationDep
from app.services import booking_service

router = APIRouter()
queue_router = APIRouter()


def _booking_filters(
    booking_status: str | None,
    village_id: uuid.UUID | None,
    service_id: uuid.UUID | None,
    crop: str | None,
    from_date: date | None,
    to_date: date | None,
) -> list:
    """Shared filter conditions for list + queue endpoints."""
    conditions = []
    if booking_status is not None:
        conditions.append(Booking.status == booking_status)
    if village_id is not None:
        conditions.append(
            Booking.field_id.in_(
                select(FarmerField.id).where(FarmerField.village_id == village_id)
            )
        )
    if service_id is not None:
        conditions.append(Booking.rental_service_id == service_id)
    if crop is not None:
        conditions.append(Booking.crop == crop)
    if from_date is not None:
        conditions.append(func.date(Booking.requested_start_at) >= from_date)
    if to_date is not None:
        conditions.append(func.date(Booking.requested_start_at) <= to_date)
    return conditions


@router.post("", response_model=BookingRead, status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: BookingCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Create a booking request (any staff user - calls, WhatsApp, walk-ins).
    The booking enters the queue as `queued` (PLAN.md 5.5)."""
    return booking_service.create_booking(session, payload, current_user)


@router.get("", response_model=Page[BookingRead])
def list_bookings(
    pagination: PaginationDep,
    booking_status: str | None = Query(None, alias="status"),
    village_id: uuid.UUID | None = Query(None),
    service_id: uuid.UUID | None = Query(None),
    crop: str | None = Query(None, max_length=60),
    from_date: date | None = Query(None),
    to_date: date | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """List/filter bookings (any staff user). Date bounds apply to the
    requested start date."""
    conditions = _booking_filters(
        booking_status, village_id, service_id, crop, from_date, to_date
    )

    total = session.exec(
        select(func.count()).select_from(Booking).where(*conditions)
    ).one()
    bookings = session.exec(
        select(Booking)
        .where(*conditions)
        .order_by(Booking.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[BookingRead](
        items=[BookingRead.model_validate(b) for b in bookings],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.get("/{booking_id}", response_model=BookingRead)
def get_booking(
    booking_id: uuid.UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    return booking_service.get_booking_or_404(session, booking_id)


@router.patch("/{booking_id}", response_model=BookingRead)
def update_booking(
    booking_id: uuid.UUID,
    payload: BookingUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Update request details (admin/manager). Priority changes need a reason."""
    booking = booking_service.get_booking_or_404(session, booking_id)
    return booking_service.update_booking(session, booking, payload, current_user)


@router.post("/{booking_id}/confirm", response_model=BookingRead)
def confirm_booking(
    booking_id: uuid.UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Confirm a queued request (admin/manager); snapshots the agreed rate."""
    booking = booking_service.get_booking_or_404(session, booking_id)
    return booking_service.confirm_booking(session, booking, current_user)


@router.post("/{booking_id}/cancel", response_model=BookingRead)
def cancel_booking(
    booking_id: uuid.UUID,
    payload: BookingStatusChange,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Cancel with a mandatory reason (admin/manager)."""
    booking = booking_service.get_booking_or_404(session, booking_id)
    return booking_service.cancel_booking(session, booking, current_user, payload.reason)


@router.post("/{booking_id}/reject", response_model=BookingRead)
def reject_booking(
    booking_id: uuid.UUID,
    payload: BookingStatusChange,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Reject with a mandatory reason (admin/manager)."""
    booking = booking_service.get_booking_or_404(session, booking_id)
    return booking_service.reject_booking(session, booking, current_user, payload.reason)


@queue_router.get("/booking-queue", response_model=Page[QueueItemRead])
def booking_queue(
    pagination: PaginationDep,
    booking_status: str | None = Query(None, alias="status"),
    village_id: uuid.UUID | None = Query(None),
    service_id: uuid.UUID | None = Query(None),
    crop: str | None = Query(None, max_length=60),
    from_date: date | None = Query(None),
    to_date: date | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """The visible, fair queue (admin/manager). Active bookings only, ordered
    priority ASC then FIFO; positions are global and computed live, so
    filtering by village/crop shows each booking's true queue position."""
    conditions = [Booking.status.in_(ACTIVE_BOOKING_STATUSES)]
    conditions.extend(
        _booking_filters(None, village_id, service_id, crop, from_date, to_date)
    )

    positions = booking_service.queue_positions(session)
    total = session.exec(
        select(func.count()).select_from(Booking).where(*conditions)
    ).one()
    bookings = session.exec(
        select(Booking)
        .where(*conditions)
        .order_by(Booking.priority, Booking.created_at)
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()

    items = []
    for b in bookings:
        item = QueueItemRead.model_validate(b)
        item.queue_position = positions[b.id]
        # Embed names for the queue UI (dropdowns/cards render them directly).
        farmer = session.get(Farmer, b.farmer_id)
        item.farmer_name = farmer.full_name if farmer else ""
        field = session.get(FarmerField, b.field_id)
        item.field_name = field.name if field else ""
        if field is not None:
            village = session.get(Village, field.village_id)
            item.village_name = village.name if village else ""
        service = session.get(RentalService, b.rental_service_id)
        item.service_name = service.name if service else ""
        items.append(item)
    return Page[QueueItemRead](
        items=items,
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )
