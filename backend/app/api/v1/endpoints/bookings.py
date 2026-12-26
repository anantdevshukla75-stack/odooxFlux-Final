import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func
from sqlmodel import Session, select

from app.api.deps import get_current_user
from app.db.session import get_session
from app.models.booking import Booking
from app.models.field import FarmerField
from app.models.user import User
from app.schemas.booking import BookingCreate, BookingRead
from app.schemas.common import Page, PaginationDep
from app.services import booking_service

router = APIRouter()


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
