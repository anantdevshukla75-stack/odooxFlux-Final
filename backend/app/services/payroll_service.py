"""Operator pay + subsidy claim business logic (PLAN.md 5.12).

Rules:
- pay calculation is server-side: hours aggregated from the operator's
  completed jobs (actual started_at..ended_at windows), rate snapshotted
  from the operator record, amount = hours x rate (OD-11 policy open);
- one active (pending/approved) pay record per operator per period - a
  409 stops accidental double-calculation, paid records never block a
  fresh period;
- subsidy expected_amount is ALWAYS recomputed server-side from
  purchase_amount x expected_subsidy_percent / 100 - never trusted;
- moving a claim to `received` requires received_amount (nothing is
  'received' without a number).
"""

import uuid
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP

from fastapi import status
from sqlalchemy import func
from sqlmodel import Session, select

from app.core.errors import ApiError
from app.models.fleet import Machine, Operator
from app.models.job import Job
from app.models.reporting import AuditLog, OperatorPayRecord, SubsidyClaim
from app.models.user import User
from app.schemas.payroll import PayCalculateRequest, SubsidyClaimCreate, SubsidyClaimUpdate
from app.services.booking_service import log_audit

MONEY = Decimal("0.01")
ACTIVE_PAY_STATUSES = ("pending", "approved")

# Allowed claim transitions (same-status PATCH is an idempotent no-op).
_CLAIM_TRANSITIONS = {
    "planned": {"documents_pending", "submitted"},
    "documents_pending": {"submitted", "planned"},
    "submitted": {"approved", "rejected"},
    "approved": {"received", "rejected"},
    "rejected": {"submitted"},
    "received": set(),
}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def get_pay_record_or_404(session: Session, record_id: uuid.UUID):
    record = session.get(OperatorPayRecord, record_id)
    if record is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="PAY_RECORD_NOT_FOUND",
            message=f"Pay record {record_id} does not exist.",
        )
    return record


def get_claim_or_404(session: Session, claim_id: uuid.UUID):
    claim = session.get(SubsidyClaim, claim_id)
    if claim is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="SUBSIDY_CLAIM_NOT_FOUND",
            message=f"Subsidy claim {claim_id} does not exist.",
        )
    return claim


def calculate_pay(
    session: Session, payload: PayCalculateRequest, actor: User
):
    """Aggregate completed-job hours for the operator inside the period and
    create a pending pay record with the rate snapshotted."""
    operator = session.get(Operator, payload.operator_id)
    if operator is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="OPERATOR_NOT_FOUND",
            message=f"Operator {payload.operator_id} does not exist.",
        )
    if payload.period_end < payload.period_start:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_PERIOD",
            message="period_end must not precede period_start.",
        )
    if operator.hourly_rate is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="OPERATOR_RATE_NOT_SET",
            message=(
                f"Operator {operator.full_name} has no hourly rate set; set "
                "one before calculating pay (OD-11 policy open)."
            ),
        )
    existing = session.exec(
        select(OperatorPayRecord).where(
            OperatorPayRecord.operator_id == operator.id,
            OperatorPayRecord.period_start == payload.period_start,
            OperatorPayRecord.period_end == payload.period_end,
            OperatorPayRecord.status.in_(ACTIVE_PAY_STATUSES),
        )
    ).first()
    if existing is not None:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="PAY_RECORD_ALREADY_EXISTS",
            message=(
                "An active pay record already exists for this operator and "
                "period; approve, pay or finish it before recalculating."
            ),
        )

    jobs = session.exec(
        select(Job).where(
            Job.operator_id == operator.id,
            Job.started_at.is_not(None),  # noqa: SLF001
            Job.ended_at.is_not(None),  # noqa: SLF001
            func.date(Job.ended_at) >= payload.period_start,
            func.date(Job.ended_at) <= payload.period_end,
        )
    ).all()
    hours = sum(
        (Decimal(int((j.ended_at - j.started_at).total_seconds())) / Decimal("3600"))
        for j in jobs
    ).quantize(Decimal("0.01"), ROUND_HALF_UP)
    amount = (hours * operator.hourly_rate).quantize(MONEY, ROUND_HALF_UP)

    record = OperatorPayRecord(
        operator_id=operator.id,
        job_id=None,
        period_start=payload.period_start,
        period_end=payload.period_end,
        hours_worked=hours,
        rate_per_hour=operator.hourly_rate,
        amount=amount,
        status="pending",
    )
    session.add(record)
    session.flush()
    log_audit(
        session, actor=actor, entity_type="operator_pay", entity_id=record.id,
        action="create",
        after_data={
            "operator": operator.full_name,
            "hours": float(hours), "amount": float(amount),
            "jobs": len(jobs),
        },
    )
    session.commit()
    session.refresh(record)
    return record


def approve_pay(session: Session, record, actor: User):
    if record.status != "pending":
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=f"Pay record is {record.status}; only pending records can be approved.",
        )
    before = record.status
    record.status = "approved"
    log_audit(
        session, actor=actor, entity_type="operator_pay", entity_id=record.id,
        action="status_change", before_data={"status": before},
        after_data={"status": "approved"},
    )
    session.commit()
    session.refresh(record)
    return record


def mark_paid(session: Session, record, actor: User):
    if record.status != "approved":
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=f"Pay record is {record.status}; only approved records can be marked paid.",
        )
    before = record.status
    record.status = "paid"
    record.paid_at = _now()
    log_audit(
        session, actor=actor, entity_type="operator_pay", entity_id=record.id,
        action="status_change", before_data={"status": before},
        after_data={"status": "paid", "paid_at": record.paid_at.isoformat()},
    )
    session.commit()
    session.refresh(record)
    return record


def create_claim(session: Session, payload: SubsidyClaimCreate, actor: User):
    machine = session.get(Machine, payload.machine_id)
    if machine is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="MACHINE_NOT_FOUND",
            message=f"Machine {payload.machine_id} does not exist.",
        )
    expected_amount = (
        payload.purchase_amount * payload.expected_subsidy_percent / Decimal("100")
    ).quantize(MONEY, ROUND_HALF_UP)
    claim = SubsidyClaim(
        machine_id=machine.id,
        scheme_name=payload.scheme_name,
        purchase_amount=payload.purchase_amount,
        expected_subsidy_percent=payload.expected_subsidy_percent,
        expected_amount=expected_amount,
        claimed_at=payload.claimed_at,
        status="planned",
        notes=payload.notes,
    )
    session.add(claim)
    session.flush()
    log_audit(
        session, actor=actor, entity_type="subsidy_claim", entity_id=claim.id,
        action="create",
        after_data={
            "machine": machine.asset_code,
            "expected_amount": float(expected_amount),
        },
    )
    session.commit()
    session.refresh(claim)
    return claim


def update_claim(session: Session, claim, payload: SubsidyClaimUpdate, actor: User):
    changes = payload.model_dump(exclude_unset=True)
    new_status = changes.pop("status", None)

    if new_status is not None and new_status != claim.status:
        if new_status not in _CLAIM_TRANSITIONS[claim.status]:
            raise ApiError(
                status_code=status.HTTP_409_CONFLICT,
                code="INVALID_STATUS_TRANSITION",
                message=(
                    f"Claim is {claim.status}; it cannot move to {new_status}."
                ),
            )
        if new_status == "received" and claim.received_amount is None and "received_amount" not in changes:
            raise ApiError(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                code="RECEIVED_AMOUNT_REQUIRED",
                message="Provide received_amount when moving a claim to received.",
            )
        before = claim.status
        claim.status = new_status
        log_audit(
            session, actor=actor, entity_type="subsidy_claim", entity_id=claim.id,
            action="status_change", before_data={"status": before},
            after_data={"status": new_status},
        )

    for key, value in changes.items():
        setattr(claim, key, value)

    # expected_amount is always recomputed server-side from the current
    # purchase_amount and percent - clients never supply it.
    claim.expected_amount = (
        claim.purchase_amount * claim.expected_subsidy_percent / Decimal("100")
    ).quantize(MONEY, ROUND_HALF_UP)

    if session.new or session.dirty:
        session.commit()
    session.refresh(claim)
    return claim
