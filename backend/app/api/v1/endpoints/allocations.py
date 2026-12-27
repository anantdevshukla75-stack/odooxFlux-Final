import uuid

from fastapi import APIRouter, Depends, Query, status
from pydantic import AwareDatetime
from sqlmodel import Session

from app.api.deps import require_roles
from app.core.errors import ApiError
from app.db.session import get_session
from app.models.assignment import MachineAssignment
from app.models.booking import Booking
from app.models.farmer import Farmer
from app.models.field import FarmerField
from app.models.fleet import Machine, Operator
from app.models.user import User, UserRole
from app.models.village import Village
from app.schemas.allocation import (
    AllocationRequest,
    AssignmentBlock,
    AssignmentCancel,
    AssignmentRead,
    AvailabilityResponse,
    RescheduleRequest,
    SlotSuggestionsResponse,
)
from app.schemas.common import Page, PaginationDep
from app.services import allocation_service, booking_service
from sqlalchemy import func
from sqlmodel import Session, select

router = APIRouter()


@router.get("/availability", response_model=AvailabilityResponse)
def availability(
    start_at: AwareDatetime | None = Query(
        None, description="Optional - when omitted, checks current status only."
    ),
    end_at: AwareDatetime | None = Query(
        None, description="Optional - when omitted, checks current status only."
    ),
    service_id: uuid.UUID | None = Query(
        None,
        description="Optional - omit to check ALL operational machines (reschedule drawer).",
    ),
    village_id: uuid.UUID | None = Query(None),
    buffer_before_minutes: int = Query(0, ge=0, le=240),
    buffer_after_minutes: int = Query(0, ge=0, le=240),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Check machine/operator availability for a window (admin/manager),
    intended travel buffers applied. Without a window, returns current
    operational status only. Advisory only - allocation re-checks under locks."""
    return allocation_service.availability(
        session,
        start_at,
        end_at,
        service_id,
        village_id,
        buffer_before_minutes,
        buffer_after_minutes,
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


@router.get("/assignments", response_model=Page[AssignmentBlock])
def list_assignments(
    pagination: PaginationDep,
    from_at: AwareDatetime | None = Query(None, description="Window start; blocks overlapping the window are returned."),
    to_at: AwareDatetime | None = Query(None, description="Window end."),
    machine_id: uuid.UUID | None = Query(None),
    operator_id: uuid.UUID | None = Query(None),
    assignment_status: str | None = Query(None, alias="status"),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """List machine assignments in a time window (admin/manager) - the
    reserved blocks for the schedule calendar. Blocks OVERLAP the window
    (partial bookings at the edges are included); buffers are returned as
    separate fields so the UI can shade travel time."""
    conditions = []
    if from_at is not None:
        conditions.append(MachineAssignment.end_at > from_at)
    if to_at is not None:
        conditions.append(MachineAssignment.start_at < to_at)
    if machine_id is not None:
        conditions.append(MachineAssignment.machine_id == machine_id)
    if operator_id is not None:
        conditions.append(MachineAssignment.operator_id == operator_id)
    if assignment_status is not None:
        conditions.append(MachineAssignment.status == assignment_status)

    query = (
        select(MachineAssignment, Machine, Operator, Booking, Farmer, FarmerField, Village)
        .join(Machine, Machine.id == MachineAssignment.machine_id)
        .join(Operator, Operator.id == MachineAssignment.operator_id)
        .join(Booking, Booking.id == MachineAssignment.booking_id)
        .join(Farmer, Farmer.id == Booking.farmer_id)
        .join(FarmerField, FarmerField.id == Booking.field_id)
        .join(Village, Village.id == FarmerField.village_id)
        .where(*conditions)
    )
    total = session.exec(
        select(func.count())
        .select_from(MachineAssignment)
        .join(Machine, Machine.id == MachineAssignment.machine_id)
        .join(Operator, Operator.id == MachineAssignment.operator_id)
        .join(Booking, Booking.id == MachineAssignment.booking_id)
        .where(*conditions)
    ).one()
    rows = session.exec(
        query.order_by(MachineAssignment.start_at)
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()

    items = [
        AssignmentBlock(
            id=a.id,
            booking_id=b.id,
            booking_code=b.booking_code,
            farmer_name=f.full_name,
            village_name=v.name if v else None,
            machine_id=m.id,
            machine_asset_code=m.asset_code,
            machine_name=m.name,
            operator_id=o.id,
            operator_name=o.full_name,
            start_at=a.start_at,
            end_at=a.end_at,
            buffer_before_minutes=a.buffer_before_minutes,
            buffer_after_minutes=a.buffer_after_minutes,
            origin_village_id=a.origin_village_id,
            destination_village_id=a.destination_village_id,
            status=a.status,
        )
        for a, m, o, b, f, fl, v in rows
    ]
    return Page[AssignmentBlock](
        items=items,
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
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
