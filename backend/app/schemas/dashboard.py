import uuid
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import DecimalAsNumber

Period = Literal["today", "week", "season"]


class DashboardSummary(BaseModel):
    """KPI snapshot (PLAN.md 5.13 definitions). Revenue/collections are
    filtered by the selected period; dues/utilization are current state.
    The utilization denominator is shown explicitly (OD-15)."""

    period: Period
    revenue: DecimalAsNumber
    collections: DecimalAsNumber
    outstanding_dues: DecimalAsNumber
    utilization_pct: int
    utilization_basis: str
    total_machines: int
    operational_machines: int
    breakdown_or_maintenance_count: int
    pending_queue_count: int
    active_jobs_count: int
    awaiting_confirmation_count: int
    total_farmers: int
    total_acres_registered: DecimalAsNumber
    overdue_invoices_count: int


class VillageDue(BaseModel):
    village_id: uuid.UUID | str
    village_name: str
    invoice_count: int
    outstanding_amount: DecimalAsNumber


class MachinePerformance(BaseModel):
    machine_id: uuid.UUID
    asset_code: str
    name: str
    machine_type: str
    status: str
    current_meter_hours: DecimalAsNumber
    jobs_completed: int
    income: DecimalAsNumber
    # P1 diesel/maintenance modules are not built yet - cost coverage stays
    # explicitly incomplete rather than silently zero (PLAN.md 5.13).
    running_cost: None = None
