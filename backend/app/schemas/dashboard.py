import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from pydantic import BaseModel, Field
from typing import Literal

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


class RevenuePoint(BaseModel):
    date: date
    revenue: DecimalAsNumber
    collections: DecimalAsNumber


class RevenueReport(BaseModel):
    from_date: date
    to_date: date
    totals_revenue: DecimalAsNumber
    totals_collections: DecimalAsNumber
    points: list[RevenuePoint]


class BookingOperationsReport(BaseModel):
    from_date: date
    to_date: date
    bookings_created: int
    bookings_completed: int
    bookings_cancelled: int
    bookings_rejected: int
    active_queue_count: int
    completion_rate_pct: int


class OperatorHoursRow(BaseModel):
    operator_id: uuid.UUID
    full_name: str
    hours_worked: DecimalAsNumber
    jobs_completed: int
    pay_records: int
    pay_amount_total: DecimalAsNumber
    pay_amount_paid: DecimalAsNumber


class OperatorHoursReport(BaseModel):
    from_date: date
    to_date: date
    operators: list[OperatorHoursRow]
