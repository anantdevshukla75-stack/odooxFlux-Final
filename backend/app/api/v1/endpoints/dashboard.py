from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

from app.api.deps import require_roles
from app.db.session import get_session
from app.models.user import User, UserRole
from app.schemas.dashboard import DashboardSummary, MachinePerformance, VillageDue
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
