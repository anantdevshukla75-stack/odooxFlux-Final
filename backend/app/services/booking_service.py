"""Booking business logic (AGENT.md 3.2: services own business rules).

Routers stay thin: HTTP concerns only. Everything here runs inside the
request's session/transaction.
"""

import uuid
from datetime import datetime, timezone

from fastapi import status
from sqlalchemy import func, text
from sqlmodel import Session, select

from app.core.errors import ApiError
from app.models.booking import Booking
from app.models.farmer import Farmer
from app.models.field import FarmerField
from app.models.reporting import AuditLog
from app.models.service import RentalService
from app.models.user import User
from app.schemas.booking import ACTIVE_BOOKING_STATUSES, BookingCreate


def generate_booking_code(session: Session) -> str:
    """DHR-YYYY-NNNN from a PostgreSQL sequence (race-safe under concurrency)."""
    seq = session.execute(text("SELECT nextval('booking_code_seq')")).scalar_one()
    year = datetime.now(timezone.utc).year
    return f"DHR-{year}-{seq:04d}"


def _get_or_422(session: Session, model, entity_id: uuid.UUID, code: str, label: str):
    """Payload-referenced entity must exist (payload FK rule: 422)."""
    obj = session.get(model, entity_id)
    if obj is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code=code,
            message=f"{label} {entity_id} does not exist.",
        )
    return obj


def get_booking_or_404(session: Session, booking_id: uuid.UUID) -> Booking:
    booking = session.get(Booking, booking_id)
    if booking is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="BOOKING_NOT_FOUND",
            message=f"Booking {booking_id} does not exist.",
        )
    return booking


def log_audit(
    session: Session,
    actor: User | None,
    entity_type: str,
    entity_id: uuid.UUID,
    action: str,
    before_data: dict | None = None,
    after_data: dict | None = None,
    reason: str | None = None,
) -> None:
    """Append an audit row. Snapshots must never contain secrets."""
    session.add(
        AuditLog(
            actor_user_id=actor.id if actor else None,
            entity_type=entity_type,
            entity_id=entity_id,
            action=action,
            before_data=before_data,
            after_data=after_data,
            reason=reason,
        )
    )


def _next_queue_position(session: Session) -> int:
    """Best-effort snapshot position: active bookings ahead + 1. The queue
    endpoint recomputes positions live; this value may go stale by design."""
    active = session.exec(
        select(func.count())
        .select_from(Booking)
        .where(Booking.status.in_(ACTIVE_BOOKING_STATUSES))
    ).one()
    return active + 1


def create_booking(session: Session, payload: BookingCreate, actor: User) -> Booking:
    """Validate references and ownership, snapshot field size, enqueue."""
    farmer = _get_or_422(session, Farmer, payload.farmer_id, "FARMER_NOT_FOUND", "Farmer")
    field = _get_or_422(session, FarmerField, payload.field_id, "FIELD_NOT_FOUND", "Field")
    _get_or_422(
        session,
        RentalService,
        payload.rental_service_id,
        "SERVICE_NOT_FOUND",
        "Rental service",
    )

    if field.farmer_id != farmer.id:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="FIELD_FARMER_MISMATCH",
            message=f"Field {field.id} does not belong to farmer {farmer.id}.",
        )

    if (
        payload.requested_start_at is not None
        and payload.requested_end_at is not None
        and payload.requested_end_at <= payload.requested_start_at
    ):
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_REQUESTED_WINDOW",
            message="requested_end_at must be after requested_start_at.",
        )

    booking = Booking(
        booking_code=generate_booking_code(session),
        farmer_id=payload.farmer_id,
        field_id=payload.field_id,
        rental_service_id=payload.rental_service_id,
        requested_by_user_id=actor.id,
        request_source=payload.request_source,
        crop=payload.crop,
        requested_start_at=payload.requested_start_at,
        requested_end_at=payload.requested_end_at,
        requested_quantity=payload.requested_quantity,
        # Snapshot preserves the agreed field size even if the field record
        # changes later (PLAN.md 4.3 bookings table).
        area_acres_snapshot=payload.area_acres_snapshot or field.area_acres,
        priority=payload.priority,
        queue_position=_next_queue_position(session),
        group_name=payload.group_name,
        status="queued",
        notes=payload.notes,
    )
    session.add(booking)
    session.flush()  # populate booking.id before the audit row
    log_audit(
        session,
        actor=actor,
        entity_type="booking",
        entity_id=booking.id,
        action="create",
        after_data={"booking_code": booking.booking_code, "status": booking.status},
    )
    session.commit()
    session.refresh(booking)
    return booking
