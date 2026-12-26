"""Controlled read-only tools and write-action preparers/executors.

Security guarantees:
- NO arbitrary SQL, NO dynamic URLs, NO LLM-chosen table names.
- Reuses existing SQLModel models & domain service functions.
- Enforces role & operator ownership scoping on every call.
- Mutations ONLY run inside `execute_confirmed_action(...)` after signature
  and replay verification.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from fastapi import status
from sqlalchemy import func
from sqlmodel import Session, select

from app.core.errors import ApiError
from app.models.booking import Booking
from app.models.fleet import Machine, Operator
from app.models.job import DieselLog, Job
from app.models.maintenance import Breakdown
from app.models.service import RentalService
from app.models.user import User, UserRole
from app.services import allocation_service, maintenance_service, reporting_service

IST = timezone(timedelta(hours=5, minutes=30))


def _today_ist() -> date:
    return datetime.now(IST).date()


def _parse_period_dates(entities: dict[str, Any]) -> tuple[date, date]:
    today = _today_ist()
    if entities.get("from_date") and entities.get("to_date"):
        try:
            d1 = date.fromisoformat(str(entities["from_date"]))
            d2 = date.fromisoformat(str(entities["to_date"]))
            if d1 <= d2:
                return d1, d2
        except ValueError:
            pass
    period = entities.get("period")
    if period == "today":
        return today, today
    if period == "week":
        return today - timedelta(days=6), today
    if period == "month":
        return today.replace(day=1), today
    return today - timedelta(days=29), today


def find_machine(session: Session, entities: dict[str, Any]) -> Machine | None:
    code = (entities.get("machine_asset_code") or "").strip()
    if code:
        m = session.exec(
            select(Machine).where(func.lower(Machine.asset_code) == code.lower())
        ).first()
        if m:
            return m
    name = (entities.get("machine_name") or "").strip()
    if name:
        return session.exec(
            select(Machine).where(func.lower(Machine.name).contains(name.lower()))
        ).first()
    return None


def find_service(session: Session, entities: dict[str, Any]) -> RentalService | None:
    name = (entities.get("service_name") or "").strip()
    if not name:
        return None
    return session.exec(
        select(RentalService).where(func.lower(RentalService.name).contains(name.lower()))
    ).first()


# ---------------- Read-Only Resolvers ----------------

def run_read_tool(
    intent: str,
    entities: dict[str, Any],
    session: Session,
    current_user: User,
) -> dict[str, Any]:
    if intent == "revenue_report":
        period = entities.get("period")
        if period in ("today", "week", "season"):
            s = reporting_service.dashboard_summary(session, period)
            return {
                "period": s.period,
                "revenue": s.revenue,
                "collections": s.collections,
                "outstanding_dues": s.outstanding_dues,
            }
        from_date, to_date = _parse_period_dates(entities)
        rep = reporting_service.revenue_report(session, from_date, to_date)
        summary = reporting_service.dashboard_summary(session, "season")
        data = rep.model_dump(mode="json")
        data["outstanding_dues"] = summary.outstanding_dues
        return data

    if intent == "booking_report":
        from_date, to_date = _parse_period_dates(entities)
        rep = reporting_service.booking_operations_report(session, from_date, to_date)
        return rep.model_dump(mode="json")

    if intent == "operator_hours":
        from_date, to_date = _parse_period_dates(entities)
        rep = reporting_service.operator_hours_report(session, from_date, to_date)
        return rep.model_dump(mode="json")

    if intent == "outstanding_dues":
        summary = reporting_service.dashboard_summary(session, "season")
        villages = reporting_service.village_dues(session)
        return {
            "total_outstanding_dues": summary.outstanding_dues,
            "overdue_invoices_count": summary.overdue_invoices_count,
            "by_village": [v.model_dump(mode="json") for v in villages[:5]],
        }

    if intent == "machine_status":
        machine = find_machine(session, entities)
        if machine is not None:
            data: dict[str, Any] = {
                "machine_id": str(machine.id),
                "asset_code": machine.asset_code,
                "name": machine.name,
                "status": machine.status,
                "current_meter_hours": float(machine.current_meter_hours),
                "next_service_due_hours": (
                    float(machine.next_service_due_hours)
                    if machine.next_service_due_hours is not None
                    else None
                ),
            }
            # Include diesel totals only for roles permitted to see diesel logs
            if current_user.role in (
                UserRole.ADMIN.value,
                UserRole.MANAGER.value,
                UserRole.MECHANIC.value,
            ):
                row = session.exec(
                    select(
                        func.coalesce(func.sum(DieselLog.quantity_litres), 0),
                        func.coalesce(func.sum(DieselLog.cost_amount), 0),
                        func.count(),
                    ).where(DieselLog.machine_id == machine.id)
                ).one()
                data["diesel_litres"] = float(row[0] or 0)
                data["diesel_cost"] = float(row[1] or 0)
                data["diesel_entries"] = int(row[2] or 0)
            return data

        # Fleet overview snapshot when no specific machine was named
        all_machines = session.exec(select(Machine)).all()
        counts: dict[str, int] = {}
        maint_list: list[dict[str, str]] = []
        breakdown_list: list[dict[str, str]] = []
        for m in all_machines:
            counts[m.status] = counts.get(m.status, 0) + 1
            if m.status == "maintenance":
                maint_list.append({"asset_code": m.asset_code, "name": m.name})
            elif m.status == "breakdown":
                breakdown_list.append({"asset_code": m.asset_code, "name": m.name})
        out: dict[str, Any] = {
            "fleet_status_counts": counts,
            "total_machines": len(all_machines),
            "maintenance_machines": maint_list,
            "breakdown_machines": breakdown_list,
        }
        if current_user.role in (
            UserRole.ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.MECHANIC.value,
        ):
            out["open_breakdowns_count"] = int(
                session.exec(
                    select(func.count())
                    .select_from(Breakdown)
                    .where(Breakdown.status.in_(("open", "in_repair")))
                ).one()
            )
        return out

    if intent == "job_completion":
        conditions = []
        if current_user.role == UserRole.OPERATOR.value:
            if not current_user.operator_id:
                return {"jobs_count": 0, "status_counts": {}}
            conditions.append(Job.operator_id == current_user.operator_id)
        rows = session.exec(select(Job.status, func.count()).where(*conditions).group_by(Job.status)).all()
        counts = dict(rows)
        pending = sum(
            counts.get(st, 0) for st in ("not_started", "in_progress", "awaiting_confirmation")
        )
        return {
            "scoped_to_operator": current_user.role == UserRole.OPERATOR.value,
            "pending_jobs_count": pending,
            "status_counts": counts,
        }

    if intent == "check_availability":
        available_machines = session.exec(
            select(Machine).where(Machine.status == "available").limit(10)
        ).all()
        available_ops = session.exec(
            select(Operator).where(Operator.status == "available").limit(10)
        ).all()
        out: dict[str, Any] = {
            "available_machines": [
                {"asset_code": m.asset_code, "name": m.name, "machine_type": m.machine_type}
                for m in available_machines
            ],
            "available_operators": [op.full_name for op in available_ops],
            "note": "Check exact time-window availability on the Schedule page before allocating.",
        }
        service = find_service(session, entities)
        req_date = entities.get("requested_date")
        if service and req_date:
            try:
                day = date.fromisoformat(str(req_date))
                from_dt = datetime(day.year, day.month, day.day, 6, 0, tzinfo=IST)
                to_dt = datetime(day.year, day.month, day.day, 18, 0, tzinfo=IST)
                slot_res = allocation_service.find_slots(
                    session,
                    service.id,
                    from_dt,
                    to_dt,
                    duration_minutes=120,
                    buffer_before_minutes=30,
                    buffer_after_minutes=30,
                )
                out["suggested_slots"] = [
                    s.model_dump(mode="json") for s in slot_res.slots[:5]
                ]
            except Exception:
                # Advisory only — never fail availability query if date parse fails
                pass
        return out

    return {}


# ---------------- Action Proposal Preparers (NO DB WRITE) ----------------

def prepare_write_proposal(
    intent: str,
    entities: dict[str, Any],
    session: Session,
) -> tuple[dict[str, Any], str, str]:
    """Return (prefilled_payload, summary, navigate_to) without writing to DB."""
    if intent == "breakdown_report":
        machine = find_machine(session, entities)
        severity = entities.get("severity") or "high"
        description = (entities.get("description") or "Reported via voice assistant").strip()
        payload: dict[str, Any] = {
            "machine_id": str(machine.id) if machine else None,
            "machine_asset_code": machine.asset_code if machine else entities.get("machine_asset_code"),
            "severity": severity,
            "description": description[:500],
        }
        label = f"{machine.name} ({machine.asset_code})" if machine else (entities.get("machine_asset_code") or "selected machine")
        summary = f"Report {severity} breakdown on {label}: \"{description[:120]}\". This will mark the machine unavailable."
        return payload, summary, f"/machines/{machine.id}" if machine else "/breakdowns"

    if intent == "create_booking":
        service = find_service(session, entities)
        payload = {
            "service_name": service.name if service else entities.get("service_name"),
            "rental_service_id": str(service.id) if service else None,
            "area_acres": entities.get("area_acres"),
            "requested_date": entities.get("requested_date"),
            "requested_time": entities.get("requested_time"),
            "crop": entities.get("crop"),
            "farmer_name": entities.get("farmer_name"),
            "village_name": entities.get("village_name"),
            "notes": entities.get("notes") or "Prepared via voice assistant",
        }
        parts = [p for p in [payload["service_name"], f"{payload['area_acres']} ac" if payload["area_acres"] else None, payload["requested_date"]] if p]
        summary = f"Open New Booking form prefilled for: {', '.join(parts) or 'equipment booking'}."
        return payload, summary, "/bookings/new"

    if intent == "job_completion":
        payload = {
            "hours_worked": entities.get("hours_worked"),
            "area_acres": entities.get("area_acres"),
            "notes": entities.get("notes") or entities.get("description") or "Reported via voice assistant",
        }
        parts = [
            f"{payload['hours_worked']} hrs" if payload["hours_worked"] is not None else None,
            f"{payload['area_acres']} acres" if payload["area_acres"] is not None else None,
        ]
        summary = f"Open Jobs to select the active job and prefill completion details ({', '.join(p for p in parts if p) or 'review readings'})."
        return payload, summary, "/jobs"

    if intent == "diesel_entry":
        machine = find_machine(session, entities)
        payload = {
            "machine_id": str(machine.id) if machine else None,
            "machine_asset_code": machine.asset_code if machine else entities.get("machine_asset_code"),
            "quantity_litres": entities.get("quantity_litres"),
            "cost_amount": entities.get("cost_amount"),
            "odometer_or_meter_hours": entities.get("odometer_or_meter_hours"),
            "notes": entities.get("notes") or "Logged via voice assistant",
        }
        label = f"{machine.name} ({machine.asset_code})" if machine else (entities.get("machine_asset_code") or "machine")
        summary = (
            f"Record {payload['quantity_litres']} L diesel fill costing ₹{payload['cost_amount']} on {label}."
        )
        return payload, summary, "/diesel/new"

    return dict(entities), f"Review proposed action for {intent}.", "/"


# ---------------- Confirmed Action Executor ----------------

def execute_confirmed_action(
    *,
    action_type: str,
    payload: dict[str, Any],
    session: Session,
    current_user: User,
) -> tuple[dict[str, Any], str, str | None]:
    """Execute ONLY strictly validated, user-confirmed actions via existing services."""
    if action_type == "breakdown_report":
        machine_id_raw = payload.get("machine_id")
        if not machine_id_raw:
            raise ApiError(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                code="MACHINE_REQUIRED",
                message="Please select a valid machine before confirming a breakdown report.",
            )
        breakdown = maintenance_service.report_breakdown(
            session,
            machine_id=uuid.UUID(str(machine_id_raw)),
            job_id=None,
            description=str(payload.get("description") or "Reported via voice assistant"),
            severity=str(payload.get("severity") or "high"),
            actor=current_user,
        )
        return (
            {
                "breakdown_id": str(breakdown.id),
                "machine_id": str(breakdown.machine_id),
                "severity": breakdown.severity,
                "status": breakdown.status,
            },
            "Breakdown reported. The machine is now marked unavailable.",
            f"/machines/{breakdown.machine_id}",
        )

    if action_type == "diesel_entry":
        if current_user.role not in (
            UserRole.ADMIN.value,
            UserRole.MANAGER.value,
            UserRole.OPERATOR.value,
        ):
            raise ApiError(
                status_code=status.HTTP_403_FORBIDDEN,
                code="FORBIDDEN",
                message="Your role cannot record diesel entries.",
            )
        machine_id_raw = payload.get("machine_id")
        litres = payload.get("quantity_litres")
        cost = payload.get("cost_amount")
        if not machine_id_raw or litres is None or cost is None:
            raise ApiError(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                code="MISSING_DIESEL_FIELDS",
                message="Machine, quantity in litres, and cost amount are required.",
            )
        machine = session.get(Machine, uuid.UUID(str(machine_id_raw)))
        if machine is None:
            raise ApiError(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                code="MACHINE_NOT_FOUND",
                message="Machine does not exist.",
            )
        log = DieselLog(
            machine_id=machine.id,
            job_id=None,
            filled_at=datetime.now(timezone.utc),
            quantity_litres=Decimal(str(litres)),
            cost_amount=Decimal(str(cost)),
            odometer_or_meter_hours=(
                Decimal(str(payload["odometer_or_meter_hours"]))
                if payload.get("odometer_or_meter_hours") is not None
                else None
            ),
            recorded_by_user_id=current_user.id,
            notes=str(payload.get("notes") or "Logged via voice assistant"),
        )
        session.add(log)
        session.commit()
        session.refresh(log)
        return (
            {
                "diesel_log_id": str(log.id),
                "machine_id": str(log.machine_id),
                "quantity_litres": float(log.quantity_litres),
                "cost_amount": float(log.cost_amount),
            },
            f"Diesel entry recorded ({float(log.quantity_litres)} L, ₹{float(log.cost_amount)}).",
            "/diesel" if current_user.role != UserRole.OPERATOR.value else "/diesel/new",
        )

    if action_type == "create_booking":
        # Booking requires exact farmer_id + field_id ownership selection on the form.
        return (
            {"prefilled_payload": payload},
            "Opening the New Booking form with your details prefilled. Please select the farmer and field to submit.",
            "/bookings/new",
        )

    if action_type == "job_completion":
        # Never invent job IDs or meter readings; operator picks the job & submits.
        return (
            {"prefilled_payload": payload},
            "Open your active job to review and submit the meter readings and completed area.",
            "/jobs",
        )

    raise ApiError(
        status_code=status.HTTP_400_BAD_REQUEST,
        code="UNSUPPORTED_ACTION",
        message=f"Action '{action_type}' cannot be executed directly via confirmation.",
    )
