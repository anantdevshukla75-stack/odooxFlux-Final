"""Allocation business logic - PLAN.md 9.2 allocation service.

OD-05 decision: transaction with row-level locks on the machine and operator
rows (PLAN.md 4.3 option 2). Every allocation path (allocate/reschedule/cancel)
locks machine first, then operator, so concurrent requests for the same
resources serialize on the row locks and can never double-book. Overlap
checks include travel buffers on BOTH assignments.
"""

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.core.errors import ApiError
from app.models.assignment import MachineAssignment
from app.models.booking import Booking
from app.models.field import FarmerField
from app.models.fleet import Machine, Operator
from app.models.user import User
from app.schemas.allocation import (
    AllocationRequest,
    AvailabilityResponse,
    MachineSlot,
    OperatorSlot,
    RescheduleRequest,
    SlotSuggestion,
    SlotSuggestionsResponse,
)
from app.services.booking_service import log_audit

ACTIVE_ASSIGNMENT_STATUSES = ("scheduled", "started")
MACHINE_OPERATIONAL = ("available", "reserved", "in_use")
OPERATOR_OPERATIONAL = ("available", "assigned")


def get_assignment_or_404(
    session: Session, assignment_id: uuid.UUID
) -> MachineAssignment:
    assignment = session.get(MachineAssignment, assignment_id)
    if assignment is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="ASSIGNMENT_NOT_FOUND",
            message=f"Assignment {assignment_id} does not exist.",
        )
    return assignment


def _conflict_error() -> ApiError:
    return ApiError(
        status_code=status.HTTP_409_CONFLICT,
        code="ALLOCATION_CONFLICT",
        message="The selected machine or operator is unavailable for this time window.",
    )


def _lock_machine(session: Session, machine_id: uuid.UUID) -> Machine:
    machine = session.exec(
        select(Machine).where(Machine.id == machine_id).with_for_update()
    ).first()
    if machine is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="MACHINE_NOT_FOUND",
            message=f"Machine {machine_id} does not exist.",
        )
    return machine


def _lock_operator(session: Session, operator_id: uuid.UUID) -> Operator:
    operator = session.exec(
        select(Operator).where(Operator.id == operator_id).with_for_update()
    ).first()
    if operator is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="OPERATOR_NOT_FOUND",
            message=f"Operator {operator_id} does not exist.",
        )
    return operator


def _overlaps(
    a: MachineAssignment, start_at, end_at, buf_before: int, buf_after: int
) -> bool:
    """Inclusive-exclusive interval overlap with buffers applied on BOTH sides."""
    a_lo = a.start_at - timedelta(minutes=a.buffer_before_minutes)
    a_hi = a.end_at + timedelta(minutes=a.buffer_after_minutes)
    b_lo = start_at - timedelta(minutes=buf_before)
    b_hi = end_at + timedelta(minutes=buf_after)
    return a_lo < b_hi and b_lo < a_hi


def _find_conflict(
    session: Session,
    *,
    machine_id: uuid.UUID | None = None,
    operator_id: uuid.UUID | None = None,
    start_at,
    end_at,
    buf_before: int = 0,
    buf_after: int = 0,
    exclude_id: uuid.UUID | None = None,
) -> MachineAssignment | None:
    conditions = [MachineAssignment.status.in_(ACTIVE_ASSIGNMENT_STATUSES)]
    if machine_id is not None:
        conditions.append(MachineAssignment.machine_id == machine_id)
    if operator_id is not None:
        conditions.append(MachineAssignment.operator_id == operator_id)
    if exclude_id is not None:
        conditions.append(MachineAssignment.id != exclude_id)
    for a in session.exec(select(MachineAssignment).where(*conditions)).all():
        if _overlaps(a, start_at, end_at, buf_before, buf_after):
            return a
    return None


def _validate_window(start_at, end_at) -> None:
    if end_at <= start_at:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_ALLOCATION_WINDOW",
            message="end_at must be after start_at.",
        )


def allocate(
    session: Session, booking: Booking, payload: AllocationRequest, actor: User
) -> MachineAssignment:
    """PLAN.md 9.2: lock, validate, check overlaps (with buffers), insert,
    flip resource + booking status, audit, commit."""
    if booking.status not in ("queued", "confirmed"):
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=(
                f"Booking is {booking.status}; only queued or confirmed "
                "bookings can be allocated."
            ),
        )
    _validate_window(payload.start_at, payload.end_at)

    # Lock order is always machine -> operator (deadlock-free).
    machine = _lock_machine(session, payload.machine_id)
    operator = _lock_operator(session, payload.operator_id)

    if machine.compatible_service_id != booking.rental_service_id:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="MACHINE_INCOMPATIBLE",
            message=(
                f"Machine {machine.asset_code} is not compatible with this "
                "booking's rental service."
            ),
        )
    if machine.status not in MACHINE_OPERATIONAL:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="MACHINE_UNAVAILABLE",
            message=f"Machine {machine.asset_code} is {machine.status}.",
        )
    if operator.status not in OPERATOR_OPERATIONAL:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="OPERATOR_UNAVAILABLE",
            message=f"Operator {operator.full_name} is {operator.status}.",
        )

    if _find_conflict(
        session,
        machine_id=machine.id,
        start_at=payload.start_at,
        end_at=payload.end_at,
        buf_before=payload.buffer_before_minutes,
        buf_after=payload.buffer_after_minutes,
    ):
        raise _conflict_error()
    if _find_conflict(
        session,
        operator_id=operator.id,
        start_at=payload.start_at,
        end_at=payload.end_at,
        buf_before=payload.buffer_before_minutes,
        buf_after=payload.buffer_after_minutes,
    ):
        raise _conflict_error()

    field = session.get(FarmerField, booking.field_id)
    booking_before = booking.status
    assignment = MachineAssignment(
        booking_id=booking.id,
        machine_id=machine.id,
        operator_id=operator.id,
        start_at=payload.start_at,
        end_at=payload.end_at,
        buffer_before_minutes=payload.buffer_before_minutes,
        buffer_after_minutes=payload.buffer_after_minutes,
        origin_village_id=machine.village_id,
        destination_village_id=field.village_id if field else None,
        status="scheduled",
    )
    session.add(assignment)
    machine.status = "reserved"
    operator.status = "assigned"
    booking.status = "allocated"
    booking.updated_at = datetime.now(timezone.utc)
    try:
        # Covers flush() and commit(): a concurrent allocation of the same
        # booking violates the partial unique index (one active assignment
        # per booking) even if both requests passed the status pre-check.
        session.flush()  # populate assignment.id before the audit rows
    except IntegrityError:
        session.rollback()
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="BOOKING_ALREADY_ALLOCATED",
            message="This booking already has an active assignment.",
        ) from None
    log_audit(
        session,
        actor=actor,
        entity_type="assignment",
        entity_id=assignment.id,
        action="create",
        after_data={
            "booking_id": str(booking.id),
            "machine": machine.asset_code,
            "operator": operator.full_name,
            "start_at": payload.start_at.isoformat(),
            "end_at": payload.end_at.isoformat(),
        },
    )
    log_audit(
        session,
        actor=actor,
        entity_type="booking",
        entity_id=booking.id,
        action="status_change",
        before_data={"status": booking_before},
        after_data={"status": "allocated"},
    )
    try:
        # Covers flush() and commit(): a concurrent allocation of the same
        # booking violates the partial unique index (one active assignment
        # per booking) even if both requests passed the status pre-check.
        session.commit()
    except IntegrityError:
        session.rollback()
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="BOOKING_ALREADY_ALLOCATED",
            message="This booking already has an active assignment.",
        ) from None
    session.refresh(assignment)
    return assignment


def reschedule(
    session: Session,
    assignment: MachineAssignment,
    payload: RescheduleRequest,
    actor: User,
) -> MachineAssignment:
    if assignment.status != "scheduled":
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=(
                f"Assignment is {assignment.status}; only scheduled "
                "assignments can be rescheduled."
            ),
        )
    _validate_window(payload.start_at, payload.end_at)

    machine = _lock_machine(session, assignment.machine_id)
    operator = _lock_operator(session, assignment.operator_id)

    # Exclude this assignment itself from conflict checks.
    if _find_conflict(
        session,
        machine_id=machine.id,
        start_at=payload.start_at,
        end_at=payload.end_at,
        buf_before=payload.buffer_before_minutes,
        buf_after=payload.buffer_after_minutes,
        exclude_id=assignment.id,
    ) or _find_conflict(
        session,
        operator_id=operator.id,
        start_at=payload.start_at,
        end_at=payload.end_at,
        buf_before=payload.buffer_before_minutes,
        buf_after=payload.buffer_after_minutes,
        exclude_id=assignment.id,
    ):
        raise _conflict_error()

    before = {
        "start_at": assignment.start_at.isoformat(),
        "end_at": assignment.end_at.isoformat(),
        "buffer_before_minutes": assignment.buffer_before_minutes,
        "buffer_after_minutes": assignment.buffer_after_minutes,
    }
    assignment.start_at = payload.start_at
    assignment.end_at = payload.end_at
    assignment.buffer_before_minutes = payload.buffer_before_minutes
    assignment.buffer_after_minutes = payload.buffer_after_minutes
    assignment.updated_at = datetime.now(timezone.utc)
    log_audit(
        session,
        actor=actor,
        entity_type="assignment",
        entity_id=assignment.id,
        action="update",
        before_data=before,
        after_data={
            "start_at": payload.start_at.isoformat(),
            "end_at": payload.end_at.isoformat(),
            "buffer_before_minutes": payload.buffer_before_minutes,
            "buffer_after_minutes": payload.buffer_after_minutes,
        },
    )
    session.commit()
    session.refresh(assignment)
    return assignment


def _has_active_assignments(
    session: Session, *, machine_id=None, operator_id=None, exclude_id=None
) -> bool:
    conditions = [MachineAssignment.status.in_(ACTIVE_ASSIGNMENT_STATUSES)]
    if machine_id is not None:
        conditions.append(MachineAssignment.machine_id == machine_id)
    if operator_id is not None:
        conditions.append(MachineAssignment.operator_id == operator_id)
    if exclude_id is not None:
        conditions.append(MachineAssignment.id != exclude_id)
    count = session.exec(
        select(func.count()).select_from(MachineAssignment).where(*conditions)
    ).one()
    return count > 0


def cancel_assignment(
    session: Session, assignment: MachineAssignment, actor: User, reason: str
) -> MachineAssignment:
    if assignment.status not in ACTIVE_ASSIGNMENT_STATUSES:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=f"Assignment is already {assignment.status}.",
        )

    machine = _lock_machine(session, assignment.machine_id)
    operator = _lock_operator(session, assignment.operator_id)
    booking = session.get(Booking, assignment.booking_id)

    before = assignment.status
    assignment.status = "cancelled"
    assignment.updated_at = datetime.now(timezone.utc)

    # Free resources only if nothing else is holding them.
    if not _has_active_assignments(
        session, machine_id=machine.id, exclude_id=assignment.id
    ):
        machine.status = "available"
    if not _has_active_assignments(
        session, operator_id=operator.id, exclude_id=assignment.id
    ):
        operator.status = "available"

    # The booking returns to the queue as confirmed (rate snapshot intact).
    if booking is not None and booking.status == "allocated":
        booking.status = "confirmed"
        booking.updated_at = datetime.now(timezone.utc)
        log_audit(
            session,
            actor=actor,
            entity_type="booking",
            entity_id=booking.id,
            action="status_change",
            before_data={"status": "allocated"},
            after_data={"status": "confirmed"},
            reason=reason,
        )

    log_audit(
        session,
        actor=actor,
        entity_type="assignment",
        entity_id=assignment.id,
        action="status_change",
        before_data={"status": before},
        after_data={"status": "cancelled"},
        reason=reason,
    )
    session.commit()
    session.refresh(assignment)
    return assignment


def availability(
    session: Session,
    start_at=None,
    end_at=None,
    service_id: uuid.UUID | None = None,
    village_id: uuid.UUID | None = None,
    buffer_before_minutes: int = 0,
    buffer_after_minutes: int = 0,
) -> AvailabilityResponse:
    """Advisory (read-only) availability check: which machines/operators are
    free. With a window: overlap checks (intended travel buffers applied).
    Without a window: current operational status only. service_id is
    OPTIONAL - omitted means "all operational machines". Does not lock
    anything; allocation re-validates under row locks."""
    if start_at is not None and end_at is not None:
        _validate_window(start_at, end_at)
    has_window = start_at is not None and end_at is not None

    machine_query = select(Machine)
    if village_id is not None:
        machine_query = machine_query.where(Machine.village_id == village_id)

    machine_slots = []
    for m in session.exec(machine_query).all():
        if service_id is not None and m.compatible_service_id != service_id:
            continue  # not relevant for this service
        reason = None
        if m.status not in MACHINE_OPERATIONAL:
            reason = f"status: {m.status}"
        elif has_window and _find_conflict(
            session,
            machine_id=m.id,
            start_at=start_at,
            end_at=end_at,
            buf_before=buffer_before_minutes,
            buf_after=buffer_after_minutes,
        ):
            reason = "already allocated in this window"
        machine_slots.append(
            MachineSlot(
                machine_id=m.id,
                name=m.name,
                asset_code=m.asset_code,
                available=reason is None,
                reason=reason,
            )
        )

    operator_slots = []
    for o in session.exec(select(Operator)).all():
        reason = None
        if o.status not in OPERATOR_OPERATIONAL:
            reason = f"status: {o.status}"
        elif has_window and _find_conflict(
            session,
            operator_id=o.id,
            start_at=start_at,
            end_at=end_at,
            buf_before=buffer_before_minutes,
            buf_after=buffer_after_minutes,
        ):
            reason = "already allocated in this window"
        operator_slots.append(
            OperatorSlot(
                operator_id=o.id,
                full_name=o.full_name,
                available=reason is None,
                reason=reason,
            )
        )

    return AvailabilityResponse(machines=machine_slots, operators=operator_slots)


MAX_SLOT_SUGGESTIONS = 20


def find_slots(
    session: Session,
    service_id: uuid.UUID,
    from_at,
    to_at,
    duration_minutes: int,
    village_id: uuid.UUID | None = None,
    buffer_before_minutes: int = 0,
    buffer_after_minutes: int = 0,
) -> SlotSuggestionsResponse:
    """Suggest concrete bookable windows (advisory, read-only).

    A slot is valid when the machine is compatible + operational, the slot
    (padded with the caller's intended buffers) fits a gap between the
    machine's active assignments (their own buffers applied), and at least
    one operational operator is free for the same effective window.
    Allocation still re-validates everything under row locks.
    """
    _validate_window(from_at, to_at)

    machine_query = select(Machine).where(
        Machine.compatible_service_id == service_id,
        Machine.status.in_(MACHINE_OPERATIONAL),
    )
    if village_id is not None:
        machine_query = machine_query.where(Machine.village_id == village_id)
    machines = session.exec(machine_query).all()
    operators = session.exec(
        select(Operator).where(Operator.status.in_(OPERATOR_OPERATIONAL))
    ).all()

    # Prefetch every active assignment once as effective (buffered) intervals.
    by_machine: dict[uuid.UUID, list[tuple]] = {}
    by_operator: dict[uuid.UUID, list[tuple]] = {}
    for a in session.exec(
        select(MachineAssignment).where(
            MachineAssignment.status.in_(ACTIVE_ASSIGNMENT_STATUSES)
        )
    ).all():
        interval = (
            a.start_at - timedelta(minutes=a.buffer_before_minutes),
            a.end_at + timedelta(minutes=a.buffer_after_minutes),
        )
        by_machine.setdefault(a.machine_id, []).append(interval)
        by_operator.setdefault(a.operator_id, []).append(interval)

    def merged_busy(intervals) -> list[tuple]:
        """Clip to the search window, then sort + merge overlaps."""
        clipped = []
        for lo, hi in intervals:
            lo, hi = max(lo, from_at), min(hi, to_at)
            if lo < hi:
                clipped.append((lo, hi))
        clipped.sort()
        merged: list[tuple] = []
        for lo, hi in clipped:
            if merged and lo <= merged[-1][1]:
                if hi > merged[-1][1]:
                    merged[-1] = (merged[-1][0], hi)
            else:
                merged.append((lo, hi))
        return merged

    def operator_free(operator_id: uuid.UUID, eff_start, eff_end) -> bool:
        for lo, hi in by_operator.get(operator_id, []):
            if lo < eff_end and eff_start < hi:
                return False
        return True

    need = timedelta(
        minutes=duration_minutes + buffer_before_minutes + buffer_after_minutes
    )
    slots: list[SlotSuggestion] = []
    if machines and operators and (to_at - from_at) >= need:
        for machine in sorted(machines, key=lambda m: m.asset_code):
            busy = merged_busy(by_machine.get(machine.id, []))
            gaps: list[tuple] = []
            cursor = from_at
            for lo, hi in busy:
                if cursor < lo:
                    gaps.append((cursor, lo))
                cursor = max(cursor, hi)
            if cursor < to_at:
                gaps.append((cursor, to_at))

            for gap_start, gap_end in gaps:
                if len(slots) >= MAX_SLOT_SUGGESTIONS:
                    break
                if gap_end - gap_start < need:
                    continue
                slot_start = gap_start + timedelta(minutes=buffer_before_minutes)
                slot_end = slot_start + timedelta(minutes=duration_minutes)
                eff_start = slot_start - timedelta(minutes=buffer_before_minutes)
                eff_end = slot_end + timedelta(minutes=buffer_after_minutes)
                for operator in operators:
                    if operator_free(operator.id, eff_start, eff_end):
                        slots.append(
                            SlotSuggestion(
                                start_at=slot_start,
                                end_at=slot_end,
                                machine_id=machine.id,
                                machine_asset_code=machine.asset_code,
                                machine_name=machine.name,
                                operator_id=operator.id,
                                operator_name=operator.full_name,
                            )
                        )
                        break
            if len(slots) >= MAX_SLOT_SUGGESTIONS:
                break

    slots.sort(key=lambda s: (s.start_at, s.machine_asset_code))
    return SlotSuggestionsResponse(
        service_id=service_id,
        from_at=from_at,
        to_at=to_at,
        duration_minutes=duration_minutes,
        buffer_before_minutes=buffer_before_minutes,
        buffer_after_minutes=buffer_after_minutes,
        slots=slots,
    )
