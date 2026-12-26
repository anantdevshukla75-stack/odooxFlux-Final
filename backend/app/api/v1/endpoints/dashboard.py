from fastapi import APIRouter, Depends, Query
from datetime import date
from sqlmodel import Session

from app.api.deps import require_roles
from app.db.session import get_session
from app.models.user import User, UserRole
from app.schemas.dashboard import (
    BookingOperationsReport,
    DashboardSummary,
    MachinePerformance,
    OperatorHoursReport,
    RevenueReport,
    VillageDue,
)
from app.services import reporting_service

router = APIRouter()


@router.get("/dashboard/summary", response_model=DashboardSummary)
def dashboard_summary(
    period: str = Query("season"),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Today/week/season KPIs (admin/manager - PLAN 5.13). Revenue and
    collections are filtered by the period; dues and utilization are a
    current snapshot."""
    return reporting_service.dashboard_summary(session, period)


@router.get("/reports/village-dues", response_model=list[VillageDue])
def village_dues(
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Outstanding dues by village (admin/manager), worst first."""
    return reporting_service.village_dues(session)


@router.get("/reports/machine-performance", response_model=list[MachinePerformance])
def machine_performance(
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Income and completed jobs per machine (admin/manager). Running cost is
    null until the P1 diesel/maintenance modules exist (PLAN 5.13)."""
    return reporting_service.machine_performance(session)


@router.get("/reports/revenue", response_model=RevenueReport)
def revenue_report(
    from_date: date | None = Query(None),
    to_date: date | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Daily revenue/collections series (admin/manager). Defaults to the last
    30 days. Revenue = issued invoice totals by issue date; collections =
    payments by paid date (PLAN 5.13)."""
    return reporting_service.revenue_report(session, from_date, to_date)


@router.get("/reports/booking-operations", response_model=BookingOperationsReport)
def booking_operations_report(
    from_date: date | None = Query(None),
    to_date: date | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Booking volume, completion and queue snapshot (admin/manager)."""
    return reporting_service.booking_operations_report(session, from_date, to_date)


@router.get("/reports/operator-hours", response_model=OperatorHoursReport)
def operator_hours_report(
    from_date: date | None = Query(None),
    to_date: date | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Operator hours/pay summary (admin/manager): hours from completed job
    windows, plus pay records whose period overlaps the window."""
    return reporting_service.operator_hours_report(session, from_date, to_date)
