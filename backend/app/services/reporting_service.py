"""Dashboard/report aggregations (PLAN.md 5.13 KPI definitions).

All numbers come straight from SQL aggregations - no client-supplied totals,
no synthetic scaling. Machine running cost is intentionally null (P1 diesel
and maintenance modules are not built; PLAN.md 5.13 forbids implying a
complete cost picture).
"""

from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import func
from sqlmodel import Session, select

from app.models.booking import Booking
from app.models.farmer import Farmer
from app.models.field import FarmerField
from app.models.fleet import Machine
from app.models.invoice import Invoice, InvoiceItem, Payment
from app.models.job import Job
from app.models.village import Village
from app.schemas.dashboard import DashboardSummary, MachinePerformance, VillageDue

ACTIVE_INVOICE_STATUSES = ("issued", "partially_paid", "paid", "overdue")
ACTIVE_QUEUE_STATUSES = ("requested", "queued", "confirmed")
MACHINE_ACTIVE_STATUSES = ("reserved", "in_use")
MACHINE_DOWN_STATUSES = ("maintenance", "breakdown")


def _period_start(period: str) -> datetime | None:
    """Revenue/collections window: start of today (UTC), last 7 days, or all."""
    now = datetime.now(timezone.utc)
    if period == "today":
        return now.replace(hour=0, minute=0, second=0, microsecond=0)
    if period == "week":
        return now - timedelta(days=7)
    return None  # season: all time


def dashboard_summary(session: Session, period: str) -> DashboardSummary:
    window_start = _period_start(period)

    revenue_conditions = [Invoice.status.in_(ACTIVE_INVOICE_STATUSES)]
    collection_conditions = []
    if window_start is not None:
        revenue_conditions.append(Invoice.issued_at >= window_start)
        collection_conditions.append(Payment.paid_at >= window_start)

    revenue = session.exec(
        select(func.coalesce(func.sum(Invoice.total_amount), 0)).where(
            *revenue_conditions
        )
    ).one()
    collections = session.exec(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(*collection_conditions)
    ).one()
    outstanding = session.exec(
        select(func.coalesce(func.sum(Invoice.balance_due), 0)).where(
            Invoice.status.in_(ACTIVE_INVOICE_STATUSES)
        )
    ).one()

    total_machines = session.exec(select(func.count()).select_from(Machine)).one()
    active_machines = session.exec(
        select(func.count())
        .select_from(Machine)
        .where(Machine.status.in_(MACHINE_ACTIVE_STATUSES))
    ).one()
    operational_machines = session.exec(
        select(func.count())
        .select_from(Machine)
        .where(~Machine.status.in_(("maintenance", "breakdown", "inactive")))
    ).one()
    down_machines = session.exec(
        select(func.count())
        .select_from(Machine)
        .where(Machine.status.in_(MACHINE_DOWN_STATUSES))
    ).one()

    def _count(model, *conditions) -> int:
        return session.exec(
            select(func.count()).select_from(model).where(*conditions)
        ).one()

    acres = session.exec(
        select(func.coalesce(func.sum(FarmerField.area_acres), 0))
    ).one()

    utilization_pct = (
        round(active_machines / total_machines * 100) if total_machines else 0
    )

    return DashboardSummary(
        period=period,
        revenue=revenue,
        collections=collections,
        outstanding_dues=outstanding,
        utilization_pct=utilization_pct,
        utilization_basis=(
            f"{active_machines} active of {total_machines} total machines (snapshot)"
        ),
        total_machines=total_machines,
        operational_machines=operational_machines,
        breakdown_or_maintenance_count=down_machines,
        pending_queue_count=_count(
            Booking, Booking.status.in_(ACTIVE_QUEUE_STATUSES)
        ),
        active_jobs_count=_count(Job, Job.status == "in_progress"),
        awaiting_confirmation_count=_count(Job, Job.status == "awaiting_confirmation"),
        total_farmers=_count(Farmer),
        total_acres_registered=acres,
        overdue_invoices_count=_count(Invoice, Invoice.status == "overdue"),
    )


def village_dues(session: Session) -> list[VillageDue]:
    """Outstanding balances grouped by the farmer's village, worst first."""
    rows = session.exec(
        select(
            Village.id,
            Village.name,
            func.count(Invoice.id),
            func.coalesce(func.sum(Invoice.balance_due), 0),
        )
        .join(Farmer, Farmer.village_id == Village.id)
        .join(Invoice, Invoice.farmer_id == Farmer.id)
        .where(
            Invoice.status.in_(ACTIVE_INVOICE_STATUSES),
            Invoice.balance_due > 0,
        )
        .group_by(Village.id, Village.name)
        .order_by(func.sum(Invoice.balance_due).desc())
    ).all()
    return [
        VillageDue(
            village_id=row[0],
            village_name=row[1],
            invoice_count=row[2],
            outstanding_amount=row[3],
        )
        for row in rows
    ]


def machine_performance(session: Session) -> list[MachinePerformance]:
    """Per-machine income (invoice lines via completed jobs) and job counts.
    Running cost stays null until diesel/maintenance data exists (P1)."""
    income_rows = session.exec(
        select(Job.machine_id, func.coalesce(func.sum(InvoiceItem.line_total), 0))
        .join(InvoiceItem, InvoiceItem.job_id == Job.id)
        .group_by(Job.machine_id)
    ).all()
    income_by_machine = {row[0]: row[1] for row in income_rows}

    completed_rows = session.exec(
        select(Job.machine_id, func.count())
        .where(Job.status == "completed")
        .group_by(Job.machine_id)
    ).all()
    completed_by_machine = {row[0]: row[1] for row in completed_rows}

    machines = session.exec(select(Machine).order_by(Machine.asset_code)).all()
    return [
        MachinePerformance(
            machine_id=m.id,
            asset_code=m.asset_code,
            name=m.name,
            machine_type=m.machine_type,
            status=m.status,
            current_meter_hours=m.current_meter_hours,
            jobs_completed=completed_by_machine.get(m.id, 0),
            income=income_by_machine.get(m.id, Decimal("0.00")),
        )
        for m in machines
    ]
