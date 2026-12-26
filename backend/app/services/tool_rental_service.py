"""Small-tool rental business logic (PLAN.md 5.9 + 9.2 tool return).

OD-10 default policy (demo assumption, team can amend):
- late_days   = calendar days past expected_return_at (no grace period)
- late_charge = tool.daily_rate x late_days           (you kept paying rent)
- damage_charge assessed by staff, validated non-negative
- refund_due  = max(deposit - late - damage, 0); any excess above the deposit
  remains a farmer receivable and is preserved in the tool_charges ledger
- a damaged tool (damage_charge > 0) goes to `repair`, never `available`

Transactions follow PLAN 9.2: lock the tool row (and the rental on return),
validate, mutate, write the charge ledger, commit. The DB partial unique
index (one active rental per tool) is the race backstop for double-issue.
"""

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP

from fastapi import status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.core.errors import ApiError
from app.models.farmer import Farmer
from app.models.tool import Tool, ToolCharge, ToolRental
from app.models.user import User
from app.schemas.tool import ToolRentalCreate, ToolReturn
from app.services.booking_service import log_audit

MONEY = Decimal("0.01")
ACTIVE_RENTAL_STATUSES = ("issued", "overdue")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def get_tool_or_404(session: Session, tool_id: uuid.UUID) -> Tool:
    tool = session.get(Tool, tool_id)
    if tool is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="TOOL_NOT_FOUND",
            message=f"Tool {tool_id} does not exist.",
        )
    return tool


def get_rental_or_404(session: Session, rental_id: uuid.UUID) -> ToolRental:
    rental = session.get(ToolRental, rental_id)
    if rental is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="TOOL_RENTAL_NOT_FOUND",
            message=f"Tool rental {rental_id} does not exist.",
        )
    return rental


def mark_overdue(session: Session) -> None:
    """Flip stale `issued` rentals past their expected return to `overdue`
    (write-on-read housekeeping; both statuses remain 'active' for the
    unique index)."""
    stale = session.exec(
        select(ToolRental).where(
            ToolRental.status == "issued",
            ToolRental.expected_return_at < _now(),
        )
    ).all()
    for rental in stale:
        rental.status = "overdue"
    if stale:
        session.commit()


def _lock_tool(session: Session, tool_id: uuid.UUID) -> Tool:
    tool = session.exec(
        select(Tool).where(Tool.id == tool_id).with_for_update()
    ).first()
    if tool is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="TOOL_NOT_FOUND",
            message=f"Tool {tool_id} does not exist.",
        )
    return tool


def issue_tool(
    session: Session, payload: ToolRentalCreate, actor: User
) -> ToolRental:
    """Issue a tool with a captured deposit (admin/manager). Locks the tool
    row; the partial unique index backstops concurrent double-issue."""
    tool = _lock_tool(session, payload.tool_id)
    if tool.status != "available":
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="TOOL_UNAVAILABLE",
            message=f"Tool {tool.asset_code} is {tool.status} and cannot be issued.",
        )
    farmer = session.get(Farmer, payload.farmer_id)
    if farmer is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="FARMER_NOT_FOUND",
            message=f"Farmer {payload.farmer_id} does not exist.",
        )
    if payload.expected_return_at <= _now():
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_RETURN_WINDOW",
            message="expected_return_at must be in the future.",
        )

    rental = ToolRental(
        tool_id=tool.id,
        farmer_id=farmer.id,
        issued_by_user_id=actor.id,
        issued_at=_now(),
        expected_return_at=payload.expected_return_at,
        checkout_condition=payload.checkout_condition,
        deposit_amount=payload.deposit_amount,
        status="issued",
        notes=payload.notes,
    )
    session.add(rental)
    tool.status = "issued"
    tool.updated_at = _now()
    session.flush()
    session.add(ToolCharge(
        tool_rental_id=rental.id, charge_type="deposit",
        amount=payload.deposit_amount, description="Deposit collected at issue",
    ))
    log_audit(
        session, actor=actor, entity_type="tool_rental", entity_id=rental.id,
        action="create",
        after_data={"tool": tool.asset_code, "deposit": float(payload.deposit_amount)},
    )
    try:
        session.commit()
    except IntegrityError:
        # Partial unique index: another request issued this tool first.
        session.rollback()
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="TOOL_ALREADY_ISSUED",
            message=f"Tool {tool.asset_code} was just issued by someone else.",
        ) from None
    session.refresh(rental)
    return rental


def return_tool(
    session: Session, rental: ToolRental, payload: ToolReturn, actor: User
) -> ToolRental:
    """PLAN 9.2 tool return: lock rental+tool, compute late days/charges from
    policy, validate the claimed late charge, compute the refund, ledger
    everything, and set the tool's next status."""
    locked_rental = session.exec(
        select(ToolRental).where(ToolRental.id == rental.id).with_for_update()
    ).first()
    tool = _lock_tool(session, locked_rental.tool_id)
    if locked_rental.status not in ACTIVE_RENTAL_STATUSES:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=f"Rental is {locked_rental.status}; only active rentals can be returned.",
        )
    if payload.returned_at < locked_rental.issued_at:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_RETURN_TIME",
            message="returned_at cannot precede the issue time.",
        )

    late_days = max(
        0, (payload.returned_at.date() - locked_rental.expected_return_at.date()).days
    )
    late_charge = (tool.daily_rate * Decimal(late_days)).quantize(MONEY, ROUND_HALF_UP)
    if (
        payload.late_charge is not None
        and payload.late_charge != late_charge
    ):
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="LATE_CHARGE_MISMATCH",
            message=(
                f"Computed late charge is {late_charge} "
                f"({late_days} late day(s) x {tool.daily_rate}/day); "
                "the backend recalculates - resubmit or omit late_charge."
            ),
        )

    damage_charge = payload.damage_charge.quantize(MONEY, ROUND_HALF_UP)
    refund_due = max(
        locked_rental.deposit_amount - late_charge - damage_charge, Decimal("0.00")
    )

    before = locked_rental.status
    locked_rental.returned_at = payload.returned_at
    locked_rental.return_condition = payload.return_condition
    locked_rental.late_days = late_days
    locked_rental.late_charge = late_charge
    locked_rental.damage_charge = damage_charge
    locked_rental.refund_due = refund_due
    locked_rental.status = "returned"
    if payload.notes:
        locked_rental.notes = payload.notes

    # A damaged tool goes to repair; a clean one returns to circulation.
    tool.condition = payload.return_condition
    tool.status = "repair" if damage_charge > 0 else "available"
    tool.updated_at = _now()

    if late_charge > 0:
        session.add(ToolCharge(
            tool_rental_id=locked_rental.id, charge_type="late",
            amount=late_charge,
            description=f"{late_days} late day(s) x {tool.daily_rate}/day",
        ))
    if damage_charge > 0:
        session.add(ToolCharge(
            tool_rental_id=locked_rental.id, charge_type="damage",
            amount=damage_charge, description=payload.return_condition,
        ))

    log_audit(
        session, actor=actor, entity_type="tool_rental",
        entity_id=locked_rental.id, action="status_change",
        before_data={"status": before},
        after_data={
            "status": "returned", "late_days": late_days,
            "late_charge": float(late_charge),
            "damage_charge": float(damage_charge),
            "refund_due": float(refund_due),
        },
        reason=payload.notes,
    )
    session.commit()
    session.refresh(locked_rental)
    return locked_rental


def record_refund(
    session: Session, rental: ToolRental, actor: User, notes: str | None
) -> ToolRental:
    """Pay out the computed refund_due and close the rental (admin/manager)."""
    locked_rental = session.exec(
        select(ToolRental).where(ToolRental.id == rental.id).with_for_update()
    ).first()
    if locked_rental.status != "returned":
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=f"Rental is {locked_rental.status}; only returned rentals can be refunded.",
        )
    if locked_rental.refund_due <= 0:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="NO_REFUND_DUE",
            message="This rental has no refund due (charges covered the deposit).",
        )
    if locked_rental.refund_paid > 0:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="ALREADY_REFUNDED",
            message="This rental's refund has already been recorded.",
        )

    before = locked_rental.status
    locked_rental.refund_paid = locked_rental.refund_due
    locked_rental.status = "closed"
    if notes:
        locked_rental.notes = notes

    session.add(ToolCharge(
        tool_rental_id=locked_rental.id, charge_type="refund",
        amount=locked_rental.refund_paid, description="Deposit refund paid out",
    ))
    log_audit(
        session, actor=actor, entity_type="tool_rental",
        entity_id=locked_rental.id, action="status_change",
        before_data={"status": before},
        after_data={"status": "closed", "refund_paid": float(locked_rental.refund_paid)},
        reason=notes,
    )
    session.commit()
    session.refresh(locked_rental)
    return locked_rental
