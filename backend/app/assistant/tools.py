"""LangChain @tool definitions and confirmed write-action executor.

Security guarantees:
- NO arbitrary SQL, NO dynamic URLs, NO LLM-chosen table names.
- Role-scoped binding (`build_assistant_tools`) PLUS runtime RBAC checks inside every tool.
- Reuses existing SQLModel models & domain service functions.
- Mutations NEVER run inside LLM tools; `propose_*` tools only return signed,
  expiring confirmation tokens. Real DB writes happen exclusively inside
  `execute_confirmed_action(...)` after signature + replay verification.
"""

from __future__ import annotations

import json
import uuid
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Literal

from fastapi import status
from langchain_core.tools import BaseTool, tool
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlmodel import Session, select

from app.assistant.permissions import (
    ADMIN_MANAGER,
    ADMIN_MANAGER_MECHANIC,
    ADMIN_MANAGER_OPERATOR,
    ALL_STAFF,
    resolve_navigation_route,
)
from app.assistant.proposal_security import sign_proposal_token
from app.assistant.schemas import AssistantIntent
from app.core.errors import ApiError
from app.models.farmer import Farmer
from app.models.field import FarmerField
from app.models.fleet import Machine, Operator
from app.models.job import DieselLog, Job
from app.models.maintenance import Breakdown, SparePart
from app.models.service import RentalService
from app.models.user import User, UserRole
from app.models.village import Village
from app.services import allocation_service, maintenance_service, reporting_service

IST = timezone(timedelta(hours=5, minutes=30))


def _today_ist() -> date:
    return datetime.now(IST).date()


def _to_json(payload: Any) -> str:
    return json.dumps(payload, default=str, ensure_ascii=False)


def _parse_period_dates(
    period: str | None = None,
    from_date: str | None = None,
    to_date: str | None = None,
) -> tuple[date, date]:
    today = _today_ist()
    if from_date and to_date:
        try:
            d1 = date.fromisoformat(str(from_date))
            d2 = date.fromisoformat(str(to_date))
            if d1 <= d2:
                return d1, d2
        except ValueError:
            pass
    if period == "today":
        return today, today
    if period == "week":
        return today - timedelta(days=6), today
    if period == "month":
        return today.replace(day=1), today
    return today - timedelta(days=29), today


def find_machine(
    session: Session,
    *,
    machine_asset_code: str | None = None,
    machine_name: str | None = None,
) -> Machine | None:
    code = (machine_asset_code or "").strip()
    if code:
        m = session.exec(
            select(Machine).where(func.lower(Machine.asset_code) == code.lower())
        ).first()
        if m:
            return m
        # Partial code match fallback (e.g. "001" or "ch-1")
        m = session.exec(
            select(Machine).where(func.lower(Machine.asset_code).contains(code.lower()))
        ).first()
        if m:
            return m
    name = (machine_name or "").strip()
    if name:
        return session.exec(
            select(Machine).where(func.lower(Machine.name).contains(name.lower()))
        ).first()
    return None


def find_service(session: Session, service_name: str | None) -> RentalService | None:
    name = (service_name or "").strip()
    if not name:
        return None
    return session.exec(
        select(RentalService).where(func.lower(RentalService.name).contains(name.lower()))
    ).first()


# ---------------- Request-Scoped Tool Context ----------------


@dataclass
class ToolExecutionContext:
    """Captures structured side-channel metadata across tool calls in one request."""

    session: Session
    current_user: User
    tools_used: list[str] = field(default_factory=list)
    tool_outputs: dict[str, Any] = field(default_factory=dict)
    entities: dict[str, Any] = field(default_factory=dict)
    missing_fields: list[str] = field(default_factory=list)
    primary_intent: AssistantIntent = "general_question"
    authorized: bool = True
    navigate_to: str | None = None
    action_proposal: dict[str, Any] | None = None
    clarification_required: bool = False

    def record(
        self,
        tool_name: str,
        intent: AssistantIntent | None,
        data: Any,
        *,
        entities: dict[str, Any] | None = None,
    ) -> None:
        self.tools_used.append(tool_name)
        self.tool_outputs[tool_name] = data
        if intent and self.action_proposal is None:
            self.primary_intent = intent
        if entities:
            for k, v in entities.items():
                if v is not None and v != "":
                    self.entities[k] = v


# ---------------- Pydantic Tool Input Schemas ----------------


class NavigateArgs(BaseModel):
    target_page: str = Field(
        description=(
            "Target page key such as dashboard, bookings, new_booking, schedule, "
            "farmers, services, machines, operators, jobs, invoices, tools, diesel, "
            "diesel_new, maintenance, breakdowns, spare_parts, operator_pay, "
            "subsidy_claims, reports."
        )
    )


class MachineStatusArgs(BaseModel):
    machine_asset_code: str | None = Field(
        default=None,
        description="Optional asset code like CH-001, TR-002, SD-001. Omit for fleet summary.",
    )
    machine_name: str | None = Field(
        default=None,
        description="Optional partial machine name if asset code is not known.",
    )


class ListMachinesArgs(BaseModel):
    status: Literal[
        "available", "reserved", "in_use", "maintenance", "breakdown", "inactive"
    ] | None = Field(default=None, description="Optional machine status filter.")
    machine_type: Literal[
        "tractor", "seed_drill", "combine_harvester", "straw_reaper"
    ] | None = Field(default=None, description="Optional machine type filter.")


class JobsSummaryArgs(BaseModel):
    status: Literal[
        "not_started", "in_progress", "awaiting_confirmation", "completed", "disputed"
    ] | None = Field(default=None, description="Optional job status filter.")


class PeriodRangeArgs(BaseModel):
    period: Literal["today", "week", "month", "season"] | None = Field(
        default=None,
        description="Period shortcut: today, week, month, or season.",
    )
    from_date: str | None = Field(default=None, description="Optional start date YYYY-MM-DD.")
    to_date: str | None = Field(default=None, description="Optional end date YYYY-MM-DD.")


class CheckAvailabilityArgs(BaseModel):
    service_name: str | None = Field(
        default=None,
        description="Optional rental service name (e.g. Seed Drill, Tractor + Rotavator).",
    )
    requested_date: str | None = Field(
        default=None,
        description="Optional ISO date YYYY-MM-DD (IST) to fetch advisory time slots.",
    )


class SearchFarmersArgs(BaseModel):
    query: str = Field(
        min_length=1,
        max_length=100,
        description="Farmer name or phone substring to search.",
    )


class OpenBreakdownsArgs(BaseModel):
    machine_asset_code: str | None = Field(
        default=None,
        description="Optional machine asset code to filter open breakdowns.",
    )


class ProposeBreakdownArgs(BaseModel):
    machine_asset_code: str = Field(
        description="Exact asset code of the machine (e.g. CH-003). Look up via list_machines if unsure."
    )
    description: str = Field(
        min_length=3,
        max_length=500,
        description="Clear description of the mechanical/operational problem.",
    )
    severity: Literal["low", "medium", "high", "critical"] = Field(
        default="high",
        description="Breakdown severity level.",
    )


class ProposeDieselArgs(BaseModel):
    machine_asset_code: str = Field(description="Asset code of the machine refueled.")
    quantity_litres: float = Field(gt=0, description="Diesel quantity filled in litres.")
    cost_amount: float = Field(ge=0, description="Total diesel cost in INR.")
    odometer_or_meter_hours: float | None = Field(
        default=None, ge=0, description="Optional hour-meter reading at refill."
    )
    notes: str | None = Field(default=None, max_length=400, description="Optional notes.")


class ProposeBookingArgs(BaseModel):
    service_name: str = Field(description="Requested rental service name.")
    area_acres: float | None = Field(
        default=None, gt=0, description="Field area in acres (never assume bigha conversion)."
    )
    requested_date: str | None = Field(default=None, description="Preferred date YYYY-MM-DD.")
    requested_time: str | None = Field(default=None, description="Preferred time HH:MM (24h IST).")
    crop: str | None = Field(default=None, max_length=80, description="Crop name if mentioned.")
    farmer_name: str | None = Field(default=None, max_length=200, description="Farmer name if mentioned.")
    village_name: str | None = Field(default=None, max_length=120, description="Village name if mentioned.")
    notes: str | None = Field(default=None, max_length=400, description="Additional notes.")


class ProposeJobCompletionArgs(BaseModel):
    hours_worked: float | None = Field(
        default=None, gt=0, description="Actual machine hours worked if stated by the user."
    )
    area_acres: float | None = Field(
        default=None, gt=0, description="Actual field area completed in acres if stated."
    )
    notes: str | None = Field(default=None, max_length=400, description="Operator notes.")


# ---------------- Role-Scoped LangChain Tool Builder ----------------


def _build_signed_proposal(
    ctx: ToolExecutionContext,
    *,
    action_type: AssistantIntent,
    payload: dict[str, Any],
    summary: str,
    nav_to: str,
) -> dict[str, Any]:
    proposal_id = uuid.uuid4()
    token, expires_at = sign_proposal_token(
        proposal_id=proposal_id,
        user_id=ctx.current_user.id,
        user_role=ctx.current_user.role,
        action_type=action_type,
        payload=payload,
    )
    proposal = {
        "proposal_id": str(proposal_id),
        "type": action_type,
        "status": "awaiting_confirmation",
        "summary": summary,
        "prefilled_payload": payload,
        "navigate_to": nav_to,
        "confirmation_token": token,
        "expires_at": expires_at.isoformat(),
    }
    ctx.action_proposal = proposal
    ctx.navigate_to = nav_to
    ctx.primary_intent = action_type
    return {
        "status": "awaiting_confirmation",
        "proposal_id": str(proposal_id),
        "summary": summary,
        "navigate_to": nav_to,
        "note": "Do NOT tell the user this was saved yet. Tell them to click Confirm & Execute to proceed.",
    }


def build_assistant_tools(ctx: ToolExecutionContext) -> list[BaseTool]:
    """Create and return ONLY the LangChain @tools allowed for ctx.current_user.role."""
    role = ctx.current_user.role
    session = ctx.session
    user = ctx.current_user
    tools: list[BaseTool] = []

    def _deny(msg: str) -> str:
        ctx.authorized = False
        return _to_json({"authorized": False, "error": msg})

    # ---------- ALL_STAFF tools ----------
    if role in ALL_STAFF:

        @tool("navigate_to_page", args_schema=NavigateArgs)
        def navigate_to_page(target_page: str) -> str:
            """Open an allowed Dharti Agri Rentals page for the current user's role."""
            route_path, permitted = resolve_navigation_route(role, target_page)
            if not permitted:
                ctx.tools_used.append("navigate_to_page")
                return _deny(f"Your role ({role}) does not have permission to open '{target_page}'.")
            if not route_path:
                ctx.record("navigate_to_page", "navigation", {"target_page": target_page, "found": False})
                return _to_json({"found": False, "message": "Unknown page name. Ask the user which page they want."})
            ctx.navigate_to = route_path
            ctx.record(
                "navigate_to_page",
                "navigation",
                {"navigate_to": route_path},
                entities={"target_page": target_page},
            )
            return _to_json({"navigate_to": route_path, "authorized": True})

        @tool("get_machine_status", args_schema=MachineStatusArgs)
        def get_machine_status(
            machine_asset_code: str | None = None,
            machine_name: str | None = None,
        ) -> str:
            """Get real-time status, meter hours, service-due marker, and (for authorized roles) diesel totals for a machine or the whole fleet."""
            if machine_asset_code or machine_name:
                machine = find_machine(
                    session,
                    machine_asset_code=machine_asset_code,
                    machine_name=machine_name,
                )
                if machine is None:
                    ctx.record("get_machine_status", "machine_status", {"found": False})
                    return _to_json(
                        {
                            "found": False,
                            "error": f"No machine matched '{machine_asset_code or machine_name}'. Call list_machines to see valid asset codes.",
                        }
                    )
                data: dict[str, Any] = {
                    "machine_id": str(machine.id),
                    "asset_code": machine.asset_code,
                    "name": machine.name,
                    "machine_type": machine.machine_type,
                    "status": machine.status,
                    "current_meter_hours": float(machine.current_meter_hours),
                    "next_service_due_hours": (
                        float(machine.next_service_due_hours)
                        if machine.next_service_due_hours is not None
                        else None
                    ),
                }
                if role in ADMIN_MANAGER_MECHANIC:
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
                ctx.record(
                    "get_machine_status",
                    "machine_status",
                    data,
                    entities={"machine_asset_code": machine.asset_code},
                )
                return _to_json(data)

            all_machines = session.exec(select(Machine).order_by(Machine.asset_code)).all()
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
                "total_machines": len(all_machines),
                "fleet_status_counts": counts,
                "maintenance_machines": maint_list,
                "breakdown_machines": breakdown_list,
            }
            if role in ADMIN_MANAGER_MECHANIC:
                out["open_breakdowns_count"] = int(
                    session.exec(
                        select(func.count())
                        .select_from(Breakdown)
                        .where(Breakdown.status.in_(("open", "in_repair")))
                    ).one()
                )
            ctx.record("get_machine_status", "machine_status", out)
            return _to_json(out)

        @tool("list_machines", args_schema=ListMachinesArgs)
        def list_machines(status: str | None = None, machine_type: str | None = None) -> str:
            """List up to 25 real machines with asset codes, names, types, statuses, and meter hours."""
            conditions = []
            if status:
                conditions.append(Machine.status == status)
            if machine_type:
                conditions.append(Machine.machine_type == machine_type)
            machines = session.exec(
                select(Machine).where(*conditions).order_by(Machine.asset_code).limit(25)
            ).all()
            rows = [
                {
                    "asset_code": m.asset_code,
                    "name": m.name,
                    "machine_type": m.machine_type,
                    "status": m.status,
                    "current_meter_hours": float(m.current_meter_hours),
                }
                for m in machines
            ]
            data = {"count": len(rows), "machines": rows}
            ctx.record("list_machines", "machine_status", data)
            return _to_json(data)

        @tool("list_rental_services")
        def list_rental_services() -> str:
            """List active rental services with their billing unit and base rate (INR)."""
            services = session.exec(
                select(RentalService)
                .where(RentalService.is_active == True)  # noqa: E712
                .order_by(RentalService.name)
            ).all()
            rows = [
                {
                    "name": s.name,
                    "billing_unit": s.billing_unit,
                    "base_rate": float(s.base_rate),
                    "description": s.description,
                }
                for s in services
            ]
            data = {"services": rows}
            ctx.record("list_rental_services", "general_question", data)
            return _to_json(data)

        @tool("propose_breakdown_report", args_schema=ProposeBreakdownArgs)
        def propose_breakdown_report(
            machine_asset_code: str,
            description: str,
            severity: str = "high",
        ) -> str:
            """Prepare a confirmation proposal to report a machine breakdown. Does NOT write to DB until user confirms."""
            machine = find_machine(session, machine_asset_code=machine_asset_code)
            if machine is None:
                ctx.missing_fields.append("machine_asset_code")
                ctx.clarification_required = True
                ctx.tools_used.append("propose_breakdown_report")
                return _to_json(
                    {
                        "ok": False,
                        "error": f"Machine '{machine_asset_code}' not found. Call list_machines to find the exact asset code.",
                    }
                )
            payload = {
                "machine_id": str(machine.id),
                "machine_asset_code": machine.asset_code,
                "severity": severity,
                "description": description.strip()[:500],
            }
            summary = (
                f"Report {severity} breakdown on {machine.name} ({machine.asset_code}): "
                f"\"{payload['description'][:120]}\". This will mark the machine unavailable."
            )
            res = _build_signed_proposal(
                ctx,
                action_type="breakdown_report",
                payload=payload,
                summary=summary,
                nav_to=f"/machines/{machine.id}",
            )
            ctx.record(
                "propose_breakdown_report",
                "breakdown_report",
                res,
                entities={
                    "machine_asset_code": machine.asset_code,
                    "severity": severity,
                },
            )
            return _to_json(res)

        tools.extend(
            [
                navigate_to_page,
                get_machine_status,
                list_machines,
                list_rental_services,
                propose_breakdown_report,
            ]
        )

    # ---------- ADMIN / MANAGER / MECHANIC tools ----------
    if role in ADMIN_MANAGER_MECHANIC:

        @tool("get_open_breakdowns", args_schema=OpenBreakdownsArgs)
        def get_open_breakdowns(machine_asset_code: str | None = None) -> str:
            """List open or in-repair machine breakdowns (latest 15)."""
            conditions = [Breakdown.status.in_(("open", "in_repair"))]
            if machine_asset_code:
                machine = find_machine(session, machine_asset_code=machine_asset_code)
                if machine is None:
                    ctx.tools_used.append("get_open_breakdowns")
                    return _to_json({"found": False, "error": f"Machine '{machine_asset_code}' not found."})
                conditions.append(Breakdown.machine_id == machine.id)
            rows_db = session.exec(
                select(Breakdown, Machine.asset_code, Machine.name)
                .join(Machine, Machine.id == Breakdown.machine_id)
                .where(*conditions)
                .order_by(Breakdown.reported_at.desc())
                .limit(15)
            ).all()
            items = [
                {
                    "asset_code": code,
                    "machine_name": name,
                    "severity": b.severity,
                    "status": b.status,
                    "description": b.description,
                    "reported_at": b.reported_at.isoformat(),
                }
                for b, code, name in rows_db
            ]
            data = {"open_breakdowns_count": len(items), "breakdowns": items}
            ctx.record("get_open_breakdowns", "machine_status", data)
            return _to_json(data)

        @tool("get_low_stock_spare_parts")
        def get_low_stock_spare_parts() -> str:
            """List spare parts whose quantity on hand is at or below reorder level."""
            parts = session.exec(
                select(SparePart)
                .where(SparePart.quantity_on_hand <= SparePart.reorder_level)
                .order_by(SparePart.name)
                .limit(20)
            ).all()
            items = [
                {
                    "sku": p.sku,
                    "name": p.name,
                    "quantity_on_hand": float(p.quantity_on_hand),
                    "reorder_level": float(p.reorder_level),
                    "unit": p.unit,
                    "unit_cost": float(p.unit_cost),
                }
                for p in parts
            ]
            data = {"low_stock_count": len(items), "parts": items}
            ctx.record("get_low_stock_spare_parts", "machine_status", data)
            return _to_json(data)

        tools.extend([get_open_breakdowns, get_low_stock_spare_parts])

    # ---------- ADMIN / MANAGER / OPERATOR tools ----------
    if role in ADMIN_MANAGER_OPERATOR:

        @tool("get_jobs_summary", args_schema=JobsSummaryArgs)
        def get_jobs_summary(status: str | None = None) -> str:
            """Get job status counts and recent jobs (automatically scoped to the logged-in operator if role is operator)."""
            conditions = []
            if role == UserRole.OPERATOR.value:
                if not user.operator_id:
                    empty = {"scoped_to_operator": True, "pending_jobs_count": 0, "status_counts": {}, "jobs": []}
                    ctx.record("get_jobs_summary", "job_completion", empty)
                    return _to_json(empty)
                conditions.append(Job.operator_id == user.operator_id)

            counts_rows = session.exec(
                select(Job.status, func.count()).where(*conditions).group_by(Job.status)
            ).all()
            status_counts = dict(counts_rows)
            pending = sum(
                status_counts.get(st, 0)
                for st in ("not_started", "in_progress", "awaiting_confirmation")
            )

            list_conditions = list(conditions)
            if status:
                list_conditions.append(Job.status == status)
            recent = session.exec(
                select(Job, Machine.asset_code)
                .join(Machine, Machine.id == Job.machine_id)
                .where(*list_conditions)
                .order_by(Job.created_at.desc())
                .limit(10)
            ).all()
            jobs_list = [
                {
                    "job_id": str(j.id),
                    "machine_asset_code": code,
                    "status": j.status,
                    "actual_area_acres": float(j.actual_area_acres) if j.actual_area_acres is not None else None,
                    "started_at": j.started_at.isoformat() if j.started_at else None,
                    "ended_at": j.ended_at.isoformat() if j.ended_at else None,
                }
                for j, code in recent
            ]
            data = {
                "scoped_to_operator": role == UserRole.OPERATOR.value,
                "pending_jobs_count": pending,
                "status_counts": status_counts,
                "recent_jobs": jobs_list,
            }
            ctx.record("get_jobs_summary", "job_completion", data)
            return _to_json(data)

        @tool("propose_diesel_entry", args_schema=ProposeDieselArgs)
        def propose_diesel_entry(
            machine_asset_code: str,
            quantity_litres: float,
            cost_amount: float,
            odometer_or_meter_hours: float | None = None,
            notes: str | None = None,
        ) -> str:
            """Prepare a confirmation proposal to log a diesel refill. Does NOT write to DB until user confirms."""
            machine = find_machine(session, machine_asset_code=machine_asset_code)
            if machine is None:
                ctx.missing_fields.append("machine_asset_code")
                ctx.clarification_required = True
                ctx.tools_used.append("propose_diesel_entry")
                return _to_json(
                    {
                        "ok": False,
                        "error": f"Machine '{machine_asset_code}' not found. Call list_machines first.",
                    }
                )
            payload = {
                "machine_id": str(machine.id),
                "machine_asset_code": machine.asset_code,
                "quantity_litres": float(quantity_litres),
                "cost_amount": float(cost_amount),
                "odometer_or_meter_hours": (
                    float(odometer_or_meter_hours) if odometer_or_meter_hours is not None else None
                ),
                "notes": (notes or "Logged via voice assistant").strip()[:400],
            }
            summary = (
                f"Record {payload['quantity_litres']} L diesel fill costing "
                f"₹{payload['cost_amount']:,.0f} on {machine.name} ({machine.asset_code})."
            )
            res = _build_signed_proposal(
                ctx,
                action_type="diesel_entry",
                payload=payload,
                summary=summary,
                nav_to="/diesel/new",
            )
            ctx.record(
                "propose_diesel_entry",
                "diesel_entry",
                res,
                entities={
                    "machine_asset_code": machine.asset_code,
                    "quantity_litres": payload["quantity_litres"],
                    "cost_amount": payload["cost_amount"],
                },
            )
            return _to_json(res)

        @tool("propose_job_completion", args_schema=ProposeJobCompletionArgs)
        def propose_job_completion(
            hours_worked: float | None = None,
            area_acres: float | None = None,
            notes: str | None = None,
        ) -> str:
            """Prepare a confirmation handoff to open the Jobs page with actual hours/area prefilled for human review. Never invents job IDs."""
            payload = {
                "hours_worked": float(hours_worked) if hours_worked is not None else None,
                "area_acres": float(area_acres) if area_acres is not None else None,
                "notes": (notes or "Reported via voice assistant").strip()[:400],
            }
            parts = [
                f"{payload['hours_worked']} hrs" if payload["hours_worked"] is not None else None,
                f"{payload['area_acres']} acres" if payload["area_acres"] is not None else None,
            ]
            label = ", ".join(p for p in parts if p) or "review readings"
            summary = f"Open Jobs to select the active job and prefill completion details ({label})."
            res = _build_signed_proposal(
                ctx,
                action_type="job_completion",
                payload=payload,
                summary=summary,
                nav_to="/jobs",
            )
            ctx.record(
                "propose_job_completion",
                "job_completion",
                res,
                entities={"hours_worked": payload["hours_worked"], "area_acres": payload["area_acres"]},
            )
            return _to_json(res)

        tools.extend([get_jobs_summary, propose_diesel_entry, propose_job_completion])

    # ---------- ADMIN / MANAGER tools ----------
    if role in ADMIN_MANAGER:

        @tool("get_revenue_report", args_schema=PeriodRangeArgs)
        def get_revenue_report(
            period: str | None = None,
            from_date: str | None = None,
            to_date: str | None = None,
        ) -> str:
            """Get billed revenue, collections, and outstanding dues for a period (today, week, month, season, or date range)."""
            if period in ("today", "week", "season") and not (from_date and to_date):
                s = reporting_service.dashboard_summary(session, period)
                data = {
                    "period": s.period,
                    "billed_revenue": float(s.revenue),
                    "collections": float(s.collections),
                    "outstanding_dues": float(s.outstanding_dues),
                    "overdue_invoices_count": s.overdue_invoices_count,
                }
            else:
                d1, d2 = _parse_period_dates(period, from_date, to_date)
                rep = reporting_service.revenue_report(session, d1, d2)
                summary = reporting_service.dashboard_summary(session, "season")
                data = {
                    "from_date": str(rep.from_date),
                    "to_date": str(rep.to_date),
                    "billed_revenue": float(rep.totals_revenue),
                    "collections": float(rep.totals_collections),
                    "outstanding_dues": float(summary.outstanding_dues),
                    "overdue_invoices_count": summary.overdue_invoices_count,
                }
            ctx.record("get_revenue_report", "revenue_report", data)
            return _to_json(data)

        @tool("get_booking_report", args_schema=PeriodRangeArgs)
        def get_booking_report(
            period: str | None = None,
            from_date: str | None = None,
            to_date: str | None = None,
        ) -> str:
            """Get booking counts (created, completed, cancelled, rejected, active queue) for a period."""
            d1, d2 = _parse_period_dates(period, from_date, to_date)
            rep = reporting_service.booking_operations_report(session, d1, d2)
            data = rep.model_dump(mode="json")
            ctx.record("get_booking_report", "booking_report", data)
            return _to_json(data)

        @tool("get_outstanding_dues")
        def get_outstanding_dues() -> str:
            """Get total outstanding farmer dues, overdue invoice count, and top 5 villages with pending balances."""
            summary = reporting_service.dashboard_summary(session, "season")
            villages = reporting_service.village_dues(session)
            data = {
                "total_outstanding_dues": float(summary.outstanding_dues),
                "overdue_invoices_count": summary.overdue_invoices_count,
                "by_village": [v.model_dump(mode="json") for v in villages[:5]],
            }
            ctx.record("get_outstanding_dues", "outstanding_dues", data)
            return _to_json(data)

        @tool("get_operator_hours", args_schema=PeriodRangeArgs)
        def get_operator_hours(
            period: str | None = None,
            from_date: str | None = None,
            to_date: str | None = None,
        ) -> str:
            """Get per-operator hours worked, completed jobs, and pay totals for a period."""
            d1, d2 = _parse_period_dates(period, from_date, to_date)
            rep = reporting_service.operator_hours_report(session, d1, d2)
            data = rep.model_dump(mode="json")
            ctx.record("get_operator_hours", "operator_hours", data)
            return _to_json(data)

        @tool("check_availability", args_schema=CheckAvailabilityArgs)
        def check_availability(
            service_name: str | None = None,
            requested_date: str | None = None,
        ) -> str:
            """Check available machines, available operators, and advisory schedule slots (when service and date are given)."""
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
                "note": "Advisory only — confirm exact slot allocation on the Schedule page.",
            }
            service = find_service(session, service_name)
            if service and requested_date:
                try:
                    day = date.fromisoformat(str(requested_date))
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
                    pass
            ctx.record(
                "check_availability",
                "check_availability",
                out,
                entities={"service_name": service_name, "requested_date": requested_date},
            )
            return _to_json(out)

        @tool("search_farmers", args_schema=SearchFarmersArgs)
        def search_farmers(query: str) -> str:
            """Search registered farmers by name or phone number, including their village and total field acreage."""
            q = query.strip().lower()
            rows = session.exec(
                select(Farmer, Village.name)
                .join(Village, Village.id == Farmer.village_id)
                .where(
                    func.lower(Farmer.full_name).contains(q)
                    | func.lower(Farmer.phone).contains(q)
                )
                .order_by(Farmer.full_name)
                .limit(10)
            ).all()
            items = []
            for farmer, village_name in rows:
                f_row = session.exec(
                    select(
                        func.count(FarmerField.id),
                        func.coalesce(func.sum(FarmerField.area_acres), 0),
                    ).where(FarmerField.farmer_id == farmer.id)
                ).one()
                items.append(
                    {
                        "full_name": farmer.full_name,
                        "phone": farmer.phone,
                        "village_name": village_name,
                        "field_count": int(f_row[0] or 0),
                        "total_acres": float(f_row[1] or 0),
                    }
                )
            data = {"count": len(items), "farmers": items}
            ctx.record("search_farmers", "create_booking", data, entities={"farmer_name": query})
            return _to_json(data)

        @tool("propose_booking", args_schema=ProposeBookingArgs)
        def propose_booking(
            service_name: str,
            area_acres: float | None = None,
            requested_date: str | None = None,
            requested_time: str | None = None,
            crop: str | None = None,
            farmer_name: str | None = None,
            village_name: str | None = None,
            notes: str | None = None,
        ) -> str:
            """Prepare a confirmation handoff to open the New Booking form prefilled with extracted details. Does NOT create a booking in DB."""
            service = find_service(session, service_name)
            payload = {
                "service_name": service.name if service else service_name,
                "rental_service_id": str(service.id) if service else None,
                "area_acres": area_acres,
                "requested_date": requested_date,
                "requested_time": requested_time,
                "crop": crop,
                "farmer_name": farmer_name,
                "village_name": village_name,
                "notes": (notes or "Prepared via voice assistant").strip()[:400],
            }
            parts = [
                payload["service_name"],
                f"{area_acres} ac" if area_acres else None,
                requested_date,
            ]
            summary = f"Open New Booking form prefilled for: {', '.join(p for p in parts if p) or 'equipment booking'}."
            res = _build_signed_proposal(
                ctx,
                action_type="create_booking",
                payload=payload,
                summary=summary,
                nav_to="/bookings/new",
            )
            ctx.record(
                "propose_booking",
                "create_booking",
                res,
                entities={
                    "service_name": payload["service_name"],
                    "area_acres": area_acres,
                    "requested_date": requested_date,
                },
            )
            return _to_json(res)

        tools.extend(
            [
                get_revenue_report,
                get_booking_report,
                get_outstanding_dues,
                get_operator_hours,
                check_availability,
                search_farmers,
                propose_booking,
            ]
        )

    return tools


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
        if current_user.role not in ADMIN_MANAGER_OPERATOR:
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
        return (
            {"prefilled_payload": payload},
            "Opening the New Booking form with your details prefilled. Please select the farmer and field to submit.",
            "/bookings/new",
        )

    if action_type == "job_completion":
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
