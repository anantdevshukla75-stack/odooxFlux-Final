import uuid

from fastapi import APIRouter, Depends, Query, status
from pydantic import AwareDatetime
from sqlmodel import Session

from app.api.deps import require_roles
from app.db.session import get_session
from app.models.user import User, UserRole
from app.schemas.allocation import (
    AllocationRequest,
    AssignmentCancel,
    AssignmentRead,
    AvailabilityResponse,
    RescheduleRequest,
    SlotSuggestionsResponse,
)
from app.services import allocation_service, booking_service

router = APIRouter()


@router.get("/availability", response_model=AvailabilityResponse)
def availability(
    service_id: uuid.UUID = Query(...),
    start_at: AwareDatetime = Query(...),
    end_at: AwareDatetime = Query(...),
    village_id: uuid.UUID | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Find compatible machine/operator slots for a service and window
    (admin/manager). Advisory only - allocation re-checks under locks."""
    return allocation_service.availability(
        session, service_id, start_at, end_at, village_id
    )


@router.get("/availability/slots", response_model=SlotSuggestionsResponse)
def availability_slots(
    service_id: uuid.UUID = Query(...),
    from_at: AwareDatetime = Query(..., description="Search window start (ISO with timezone)."),
    to_at: AwareDatetime = Query(..., description="Search window end (ISO with timezone)."),
    duration_minutes: int = Query(..., ge=1, le=1440),
    village_id: uuid.UUID | None = Query(None),
    buffer_before_minutes: int = Query(0, ge=0, le=240),
    buffer_after_minutes: int = Query(0, ge=0, le=240),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Suggest concrete bookable slots (admin/manager): machine + operator
    free for the whole window, buffers included. Advisory - allocation
    re-validates under locks."""
    return allocation_service.find_slots(
        session,
        service_id,
        from_at,
        to_at,
        duration_minutes,
        village_id,
        buffer_before_minutes,
        buffer_after_minutes,
    )


@router.post(
    "/bookings/{booking_id}/allocate",
    response_model=AssignmentRead,
    status_code=status.HTTP_201_CREATED,
)
def allocate(
    booking_id: uuid.UUID,
    payload: AllocationRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Atomically reserve machine + operator for a booking (admin/manager).
    409 ALLOCATION_CONFLICT on overlap (buffers included)."""
    booking = booking_service.get_booking_or_404(session, booking_id)
    return allocation_service.allocate(session, booking, payload, current_user)


@router.post(
    "/assignments/{assignment_id}/reschedule", response_model=AssignmentRead
)
def reschedule(
    assignment_id: uuid.UUID,
    payload: RescheduleRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Move a scheduled assignment to a new window (admin/manager). Buffers
    must be re-stated explicitly."""
    assignment = allocation_service.get_assignment_or_404(session, assignment_id)
    return allocation_service.reschedule(session, assignment, payload, current_user)


@router.post("/assignments/{assignment_id}/cancel", response_model=AssignmentRead)
def cancel_assignment(
    assignment_id: uuid.UUID,
    payload: AssignmentCancel,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Cancel an allocation with a mandatory reason (admin/manager). Frees the
    machine/operator and returns the booking to the queue as confirmed."""
    assignment = allocation_service.get_assignment_or_404(session, assignment_id)
    return allocation_service.cancel_assignment(
        session, assignment, current_user, payload.reason
    )
