"""Dashboard/report aggregations (PLAN.md 5.13 KPI definitions).

All numbers come straight from SQL aggregations - no client-supplied totals,
no synthetic scaling. Machine running cost is intentionally null (P1 diesel
and maintenance modules are not built; PLAN.md 5.13 forbids implying a
complete cost picture).
"""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import func
from sqlmodel import Session, select

from app.models.booking import Booking
from app.models.farmer import Farmer
from app.models.field import FarmerField
from app.models.fleet import Machine, Operator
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


def _default_window(from_date: date | None, to_date: date | None) -> tuple[date, date]:
    if to_date is None:
        to_date = datetime.now(timezone.utc).date()
    if from_date is None:
        from_date = to_date - timedelta(days=29)
    return from_date, to_date


def _validate_range(from_date: date, to_date: date) -> None:
    from app.core.errors import ApiError
    from fastapi import status as http

    if from_date > to_date:
        raise ApiError(
            status_code=http.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_DATE_RANGE",
            message="from_date must not be after to_date.",
        )


def revenue_report(session: Session, from_date: date | None, to_date: date | None):
    """Daily revenue/collections series (PLAN 5.13: revenue = issued invoice
    totals by issue date; collections = payments by paid date)."""
    from app.schemas.dashboard import RevenuePoint, RevenueReport

    from_date, to_date = _default_window(from_date, to_date)
    _validate_range(from_date, to_date)

    revenue_rows = session.exec(
        select(func.date(Invoice.issued_at), func.sum(Invoice.total_amount))
        .where(
            Invoice.status.in_(ACTIVE_INVOICE_STATUSES),
            func.date(Invoice.issued_at) >= from_date,
            func.date(Invoice.issued_at) <= to_date,
        )
        .group_by(func.date(Invoice.issued_at))
    ).all()
    collection_rows = session.exec(
        select(func.date(Payment.paid_at), func.sum(Payment.amount))
        .where(
            func.date(Payment.paid_at) >= from_date,
            func.date(Payment.paid_at) <= to_date,
        )
        .group_by(func.date(Payment.paid_at))
    ).all()
    revenue_by_day = {row[0]: row[1] or Decimal("0") for row in revenue_rows}
    collections_by_day = {row[0]: row[1] or Decimal("0") for row in collection_rows}

    points = []
    day = from_date
    while day <= to_date:
        points.append(
            RevenuePoint(
                date=day,
                revenue=revenue_by_day.get(day, Decimal("0.00")),
                collections=collections_by_day.get(day, Decimal("0.00")),
            )
        )
        day += timedelta(days=1)
    return RevenueReport(
        from_date=from_date,
        to_date=to_date,
        totals_revenue=sum(revenue_by_day.values()) if revenue_by_day else Decimal("0.00"),
        totals_collections=(
            sum(collections_by_day.values()) if collections_by_day else Decimal("0.00")
        ),
        points=points,
    )


def booking_operations_report(session: Session, from_date: date | None, to_date: date | None):
    from app.schemas.dashboard import BookingOperationsReport

    from_date, to_date = _default_window(from_date, to_date)
    _validate_range(from_date, to_date)

    def _count(model, *conditions) -> int:
        return session.exec(
            select(func.count()).select_from(model).where(*conditions)
        ).one()

    created = _count(
        Booking,
        func.date(Booking.created_at) >= from_date,
        func.date(Booking.created_at) <= to_date,
    )
    completed = _count(
        Booking,
        Booking.status == "completed",
        func.date(Booking.updated_at) >= from_date,
        func.date(Booking.updated_at) <= to_date,
    )
    cancelled = _count(
        Booking,
        Booking.status == "cancelled",
        func.date(Booking.updated_at) >= from_date,
        func.date(Booking.updated_at) <= to_date,
    )
    rejected = _count(
        Booking,
        Booking.status == "rejected",
        func.date(Booking.updated_at) >= from_date,
        func.date(Booking.updated_at) <= to_date,
    )
    active_queue = _count(Booking, Booking.status.in_(ACTIVE_QUEUE_STATUSES))
    rate = round(completed / created * 100) if created else 0
    return BookingOperationsReport(
        from_date=from_date,
        to_date=to_date,
        bookings_created=created,
        bookings_completed=completed,
        bookings_cancelled=cancelled,
        bookings_rejected=rejected,
        active_queue_count=active_queue,
        completion_rate_pct=rate,
    )


def operator_hours_report(session: Session, from_date: date | None, to_date: date | None):
    """Per-operator hours (completed job windows), job counts and pay
    summaries for records whose period overlaps the window."""
    from app.models.reporting import OperatorPayRecord
    from app.schemas.dashboard import OperatorHoursReport, OperatorHoursRow

    from_date, to_date = _default_window(from_date, to_date)
    _validate_range(from_date, to_date)

    operators = session.exec(select(Operator).order_by(Operator.full_name)).all()
    hours_rows = session.exec(
        select(
            Job.operator_id,
            func.sum(
                func.extract("epoch", Job.ended_at - Job.started_at) / 3600
            ),
            func.count(),
        )
        .where(
            Job.started_at.is_not(None),  # noqa: SLF001
            Job.ended_at.is_not(None),  # noqa: SLF001
            func.date(Job.ended_at) >= from_date,
            func.date(Job.ended_at) <= to_date,
        )
        .group_by(Job.operator_id)
    ).all()
    hours_by_op = {row[0]: (row[1] or Decimal("0"), row[2]) for row in hours_rows}

    pay_by_op: dict = {}
    for record in session.exec(select(OperatorPayRecord)).all():
        if record.period_start <= to_date and record.period_end >= from_date:
            agg = pay_by_op.setdefault(
                record.operator_id, {"count": 0, "total": Decimal("0"), "paid": Decimal("0")}
            )
            agg["count"] += 1
            agg["total"] += record.amount or Decimal("0")
            if record.status == "paid":
                agg["paid"] += record.amount or Decimal("0")

    rows = []
    for op in operators:
        hours, jobs = hours_by_op.get(op.id, (Decimal("0"), 0))
        agg = pay_by_op.get(op.id, {"count": 0, "total": Decimal("0"), "paid": Decimal("0")})
        rows.append(
            OperatorHoursRow(
                operator_id=op.id,
                full_name=op.full_name,
                hours_worked=(Decimal(hours)).quantize(Decimal("0.01")),
                jobs_completed=jobs,
                pay_records=agg["count"],
                pay_amount_total=agg["total"],
                pay_amount_paid=agg["paid"],
            )
        )
    return OperatorHoursReport(from_date=from_date, to_date=to_date, operators=rows)
