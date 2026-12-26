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
