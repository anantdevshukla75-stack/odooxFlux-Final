"""Job execution business logic (PLAN.md 9.2 "Job completion and billing").

Permission model: admin/manager always; an operator only for jobs assigned
to their own operator record. Billable quantity is ALWAYS computed on the
backend from the service's billing unit - never accepted from the client.
"""

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP

from fastapi import status
from sqlmodel import Session, select

from app.core.errors import ApiError
from app.models.assignment import MachineAssignment
from app.models.booking import Booking
from app.models.fleet import Machine, Operator
from app.models.job import Job
from app.models.reporting import AuditLog
from app.models.service import RentalService
from app.models.user import User
from app.schemas.job import ExecutionUpdate, FarmerConfirmation, JobStart
from app.services.allocation_service import _has_active_assignments
from app.services.booking_service import log_audit

MODIFYING_STATUSES = ("in_progress",)


def get_job_or_404(session: Session, job_id: uuid.UUID) -> Job:
    job = session.get(Job, job_id)
    if job is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="JOB_NOT_FOUND",
            message=f"Job {job_id} does not exist.",
        )
    return job


def require_assigned(user: User, operator_id: uuid.UUID) -> None:
    """Assigned operator OR admin/manager (PLAN 5.7). Backend-enforced RBAC."""
    if user.role in ("admin", "manager"):
        return
    if user.role == "operator" and user.operator_id == operator_id:
        return
    raise ApiError(
        status_code=status.HTTP_403_FORBIDDEN,
        code="FORBIDDEN",
        message="Only the assigned operator, a manager or an admin can perform this action.",
    )


def _now() -> datetime:
    return datetime.now(timezone.utc)


def start_job(
    session: Session, assignment: MachineAssignment, payload: JobStart, actor: User
) -> Job:
    """scheduled assignment -> in_progress job. Creates the job exactly once
    (booking_id is unique on jobs) and flips machine/booking/assignment state."""
    if assignment.status != "scheduled":
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=f"Assignment is {assignment.status}; only scheduled work can be started.",
        )
    booking = session.get(Booking, assignment.booking_id)
    machine = session.get(Machine, assignment.machine_id)

    job = Job(
        booking_id=assignment.booking_id,
        machine_id=assignment.machine_id,
        operator_id=assignment.operator_id,
        started_at=_now(),
        start_meter_hours=payload.start_meter_hours,
        operator_notes=payload.operator_notes,
        status="in_progress",
    )
    assignment.status = "started"
    assignment.updated_at = _now()
    machine.status = "in_use"
    booking.status = "in_progress"
    booking.updated_at = _now()
    session.add(job)
    session.flush()
    log_audit(
        session,
        actor=actor,
        entity_type="job",
        entity_id=job.id,
        action="create",
        after_data={"booking_id": str(job.booking_id), "status": "in_progress"},
    )
    session.commit()
    session.refresh(job)
    return job


def update_execution(
    session: Session, job: Job, payload: ExecutionUpdate, actor: User
) -> Job:
    if job.status not in MODIFYING_STATUSES:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=f"Job is {job.status}; execution can only be updated while in progress.",
        )

    changes = payload.model_dump(exclude_unset=True)
    if changes:
        for key, value in changes.items():
            setattr(job, key, value)
        # Validate meters after merging with existing values.
        if (
            job.start_meter_hours is not None
            and job.end_meter_hours is not None
            and job.end_meter_hours < job.start_meter_hours
        ):
            raise ApiError(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                code="INVALID_METER_READING",
                message="end_meter_hours cannot be lower than start_meter_hours.",
            )
        job.updated_at = _now()
        log_audit(
            session,
            actor=actor,
            entity_type="job",
            entity_id=job.id,
            action="update",
            after_data={k: (float(v) if isinstance(v, Decimal) else v) for k, v in changes.items()},
        )
        session.commit()
        session.refresh(job)
    return job


def attach_completion_photo(
    session: Session, job: Job, photo_key: str, actor: User
) -> Job:
    if job.status not in MODIFYING_STATUSES:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=f"Job is {job.status}; evidence can only be attached while in progress.",
        )
    job.completion_photo_key = photo_key
    job.updated_at = _now()
    log_audit(
        session,
        actor=actor,
        entity_type="job",
        entity_id=job.id,
        action="update",
        after_data={"completion_photo_key": photo_key},
    )
    session.commit()
    session.refresh(job)
    return job


def record_confirmation(
    session: Session, job: Job, payload: FarmerConfirmation, actor: User
) -> Job:
    """Record farmer confirmation (staff-assisted in MVP - the method field
    records WHO/HOW per PLAN.md). Unconfirmed -> disputed."""
    if job.status not in ("in_progress", "awaiting_confirmation"):
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=f"Job is {job.status} and can no longer be confirmed.",
        )

    before = job.status
    if payload.confirmed:
        job.farmer_confirmed = True
        job.farmer_confirmed_at = _now()
        job.farmer_confirmation_method = payload.confirmation_method
        # A confirmation finishes an otherwise-complete job.
        job.status = "completed" if job.status == "awaiting_confirmation" else job.status
    else:
        job.status = "disputed"
    job.updated_at = _now()
    log_audit(
        session,
        actor=actor,
        entity_type="job",
        entity_id=job.id,
        action="status_change",
        before_data={"status": before},
        after_data={
            "farmer_confirmed": job.farmer_confirmed,
            "status": job.status,
            "method": payload.confirmation_method,
        },
        reason=payload.notes,
    )
    session.commit()
    session.refresh(job)
    return job


def _billable_quantity(session: Session, job: Job) -> Decimal:
    """Backend-computed billable quantity by service billing unit:
    hour -> meter hours minus approved non-billable time; acre -> actual area;
    day -> calendar days worked (minimum 1)."""
    booking = session.get(Booking, job.booking_id)
    service = session.get(RentalService, booking.rental_service_id)

    if service.billing_unit == "hour":
        hours = (job.end_meter_hours or Decimal("0")) - (job.start_meter_hours or Decimal("0"))
        hours -= Decimal(job.non_billable_minutes) / Decimal("60")
        return max(hours, Decimal("0")).quantize(Decimal("0.001"), ROUND_HALF_UP)
    if service.billing_unit == "acre":
        return (job.actual_area_acres or Decimal("0")).quantize(
            Decimal("0.001"), ROUND_HALF_UP
        )
    # day
    if job.started_at is None or job.ended_at is None:
        return Decimal("1.000")
    days = (job.ended_at.date() - job.started_at.date()).days + 1
    return Decimal(max(days, 1)).quantize(Decimal("0.001"), ROUND_HALF_UP)


def complete_job(session: Session, job: Job, actor: User) -> Job:
    """PLAN 9.2: validate readings, compute billable quantity, update job +
    booking + machine meter/availability, complete the assignment. Invoice
    creation stays a separate manager action (PLAN 5.11 DECISION)."""
    if job.status != "in_progress":
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=f"Job is {job.status}; only in-progress jobs can be completed.",
        )

    booking = session.get(Booking, job.booking_id)
    service = session.get(RentalService, booking.rental_service_id)
    machine = session.get(Machine, job.machine_id)

    # Service-specific completion requirements.
    missing = []
    if service.billing_unit == "hour" and job.end_meter_hours is None:
        missing.append("end_meter_hours")
    if service.billing_unit == "acre" and job.actual_area_acres is None:
        missing.append("actual_area_acres")
    if missing:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="COMPLETION_REQUIREMENTS",
            message=f"Cannot complete: missing {', '.join(missing)} for a "
            f"{service.billing_unit}-billed service.",
        )
    if (
        job.start_meter_hours is not None
        and job.end_meter_hours is not None
        and job.end_meter_hours < job.start_meter_hours
    ):
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_METER_READING",
            message="end_meter_hours cannot be lower than start_meter_hours.",
        )

    job.ended_at = _now()
    job.billable_quantity = _billable_quantity(session, job)
    job.status = "completed" if job.farmer_confirmed else "awaiting_confirmation"
    job.updated_at = _now()

    # Machine meter advances monotonically; availability returns if the
    # machine has no other active assignment.
    machine.current_meter_hours = max(
        machine.current_meter_hours, job.end_meter_hours or machine.current_meter_hours
    )
    assignment = session.exec(
        select(MachineAssignment).where(
            MachineAssignment.booking_id == job.booking_id,
            MachineAssignment.status.in_(("scheduled", "started")),
        )
    ).first()
    if assignment is not None:
        assignment.status = "completed"
        assignment.updated_at = _now()
    if not _has_active_assignments(session, machine_id=machine.id):
        machine.status = "available"
    operator = session.get(Operator, job.operator_id)
    if operator is not None and not _has_active_assignments(
        session, operator_id=operator.id
    ):
        operator.status = "available"

    booking.status = "completed"
    booking.updated_at = _now()

    log_audit(
        session,
        actor=actor,
        entity_type="job",
        entity_id=job.id,
        action="status_change",
        before_data={"status": "in_progress"},
        after_data={
            "status": job.status,
            "billable_quantity": float(job.billable_quantity),
            "machine_meter_hours": float(machine.current_meter_hours),
        },
    )
    session.commit()
    session.refresh(job)
    return job
