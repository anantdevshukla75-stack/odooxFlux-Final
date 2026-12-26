"""Maintenance/breakdown/spare-parts business logic (PLAN.md 5.10 + Journey E).

Rules:
- reporting a breakdown flips the machine to `breakdown` (unavailable for
  allocation - Journey E step 4);
- resolving it flips the machine back to `available`, but only when no other
  open/in_repair breakdown exists for that machine and it is not in
  maintenance for another reason;
- recording spare-part usage is transactional: the part row is locked,
  stock is checked and decremented, and the unit cost is snapshotted so
  historical repair costs never drift with price changes.
"""

import uuid
from datetime import datetime, timezone

from fastapi import status
from sqlmodel import Session, select

from app.core.errors import ApiError
from app.models.fleet import Machine
from app.models.job import Job
from app.models.maintenance import Breakdown, SparePart, SparePartUsage
from app.models.reporting import AuditLog
from app.models.user import User
from app.schemas.maintenance import BreakdownUpdate, SparePartUsageCreate

ACTIVE_BREAKDOWN_STATUSES = ("open", "in_repair")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def get_breakdown_or_404(session: Session, breakdown_id: uuid.UUID) -> Breakdown:
    breakdown = session.get(Breakdown, breakdown_id)
    if breakdown is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="BREAKDOWN_NOT_FOUND",
            message=f"Breakdown {breakdown_id} does not exist.",
        )
    return breakdown


def _log(session, actor, entity_type, entity_id, action, before_data=None, after_data=None, reason=None):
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


def report_breakdown(
    session: Session,
    *,
    machine_id: uuid.UUID,
    job_id: uuid.UUID | None,
    description: str,
    severity: str,
    actor: User,
) -> Breakdown:
    machine = session.get(Machine, machine_id)
    if machine is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="MACHINE_NOT_FOUND",
            message=f"Machine {machine_id} does not exist.",
        )
    if job_id is not None:
        job = session.get(Job, job_id)
        if job is None:
            raise ApiError(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                code="JOB_NOT_FOUND",
                message=f"Job {job_id} does not exist.",
            )
        if job.machine_id != machine.id:
            raise ApiError(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                code="JOB_MACHINE_MISMATCH",
                message=(
                    f"Job {job.id} was performed on a different machine than "
                    f"{machine.asset_code}."
                ),
            )

    breakdown = Breakdown(
        machine_id=machine.id,
        job_id=job_id,
        reported_at=_now(),
        description=description,
        severity=severity,
        status="open",
    )
    session.add(breakdown)
    machine.status = "breakdown"  # Journey E: breakdown marks machine unavailable
    machine.updated_at = _now()
    session.flush()
    _log(
        session, actor, "breakdown", breakdown.id, "create",
        after_data={"machine": machine.asset_code, "severity": severity, "status": "open"},
    )
    session.commit()
    session.refresh(breakdown)
    return breakdown


# Allowed transitions (PLAN 6.1 statuses; quick fixes may skip in_repair).
_BREAKDOWN_TRANSITIONS = {
    "open": {"in_repair", "resolved"},
    "in_repair": {"resolved"},
    "resolved": {"closed"},
    "closed": set(),
}


def update_breakdown(
    session: Session,
    breakdown: Breakdown,
    payload: BreakdownUpdate,
    actor: User,
) -> Breakdown:
    changes = payload.model_dump(exclude_unset=True)
    new_status = changes.pop("status", None)
    if new_status is not None and new_status != breakdown.status:
        if new_status not in _BREAKDOWN_TRANSITIONS[breakdown.status]:
            raise ApiError(
                status_code=status.HTTP_409_CONFLICT,
                code="INVALID_STATUS_TRANSITION",
                message=(
                    f"Breakdown is {breakdown.status}; it cannot move to "
                    f"{new_status}."
                ),
            )
        before = breakdown.status
        breakdown.status = new_status
        if new_status == "resolved":
            breakdown.resolved_at = _now()
            # Machine returns to service only if nothing else holds it.
            still_broken = session.exec(
                select(Breakdown).where(
                    Breakdown.machine_id == breakdown.machine_id,
                    Breakdown.status.in_(ACTIVE_BREAKDOWN_STATUSES),
                    Breakdown.id != breakdown.id,
                )
            ).first()
            machine = session.get(Machine, breakdown.machine_id)
            if not still_broken and machine is not None and machine.status == "breakdown":
                machine.status = "available"
                machine.updated_at = _now()
        _log(
            session, actor, "breakdown", breakdown.id, "status_change",
            before_data={"status": before}, after_data={"status": new_status},
            reason=changes.get("resolution_notes"),
        )

    if "assigned_mechanic_user_id" in changes:
        mechanic = session.get(User, changes["assigned_mechanic_user_id"])
        if mechanic is None:
            raise ApiError(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                code="USER_NOT_FOUND",
                message=f"User {changes['assigned_mechanic_user_id']} does not exist.",
            )
    for key, value in changes.items():
        setattr(breakdown, key, value)

    if session.new or session.dirty:
        session.commit()
    session.refresh(breakdown)
    return breakdown


def record_part_usage(
    session: Session,
    breakdown: Breakdown,
    payload: SparePartUsageCreate,
    actor: User,
) -> SparePartUsage:
    """Lock the part row, check stock, decrement, snapshot the unit cost."""
    if breakdown.status not in ACTIVE_BREAKDOWN_STATUSES:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=(
                f"Breakdown is {breakdown.status}; parts are recorded during "
                "open or in-repair work only."
            ),
        )
    part = session.exec(
        select(SparePart)
        .where(SparePart.id == payload.spare_part_id)
        .with_for_update()
    ).first()
    if part is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="SPARE_PART_NOT_FOUND",
            message=f"Spare part {payload.spare_part_id} does not exist.",
        )
    if part.quantity_on_hand < payload.quantity_used:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INSUFFICIENT_STOCK",
            message=(
                f"Only {part.quantity_on_hand} {part.unit}(s) of {part.sku} on "
                f"hand; {payload.quantity_used} requested."
            ),
        )

    usage = SparePartUsage(
        breakdown_id=breakdown.id,
        spare_part_id=part.id,
        quantity_used=payload.quantity_used,
        unit_cost_snapshot=part.unit_cost,
        created_at=_now(),
    )
    session.add(usage)
    part.quantity_on_hand = part.quantity_on_hand - payload.quantity_used
    part.updated_at = _now()
    session.commit()
    session.refresh(usage)
    return usage
