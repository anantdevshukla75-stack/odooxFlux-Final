import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func
from sqlmodel import Session, select

from app.api.deps import get_current_user, require_roles
from app.core.errors import ApiError
from app.db.session import get_session
from app.models.fleet import Machine
from app.models.job import DieselLog, Job
from app.models.maintenance import Breakdown, MaintenanceRecord, SparePartUsage
from app.models.user import User, UserRole
from app.schemas.common import Page, PaginationDep
from app.schemas.diesel import DieselLogCreate, DieselLogRead, MachineCostSummary

router = APIRouter()
costs_router = APIRouter()


def _get_machine_or_404(session: Session, machine_id: uuid.UUID) -> Machine:
    machine = session.get(Machine, machine_id)
    if machine is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="MACHINE_NOT_FOUND",
            message=f"Machine {machine_id} does not exist.",
        )
    return machine


@router.get("", response_model=Page[DieselLogRead])
def list_diesel_logs(
    pagination: PaginationDep,
    machine_id: uuid.UUID | None = Query(None),
    job_id: uuid.UUID | None = Query(None),
    from_date: date | None = Query(None),
    to_date: date | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.MECHANIC)
    ),
):
    """List/filter diesel fills (admin/manager/mechanic - PLAN 5.8)."""
    conditions = []
    if machine_id is not None:
        conditions.append(DieselLog.machine_id == machine_id)
    if job_id is not None:
        conditions.append(DieselLog.job_id == job_id)
    if from_date is not None:
        conditions.append(func.date(DieselLog.filled_at) >= from_date)
    if to_date is not None:
        conditions.append(func.date(DieselLog.filled_at) <= to_date)

    total = session.exec(
        select(func.count()).select_from(DieselLog).where(*conditions)
    ).one()
    logs = session.exec(
        select(DieselLog)
        .where(*conditions)
        .order_by(DieselLog.filled_at.desc())
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[DieselLogRead](
        items=[DieselLogRead.model_validate(d) for d in logs],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post("", response_model=DieselLogRead, status_code=status.HTTP_201_CREATED)
def create_diesel_log(
    payload: DieselLogCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
    ),
):
    """Record a diesel fill (operator/manager per PLAN 5.8; admin has full
    access per the roles table). If a job is referenced, it must belong to
    the same machine."""
    machine = session.get(Machine, payload.machine_id)
    if machine is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="MACHINE_NOT_FOUND",
            message=f"Machine {payload.machine_id} does not exist.",
        )
    if payload.job_id is not None:
        job = session.get(Job, payload.job_id)
        if job is None:
            raise ApiError(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                code="JOB_NOT_FOUND",
                message=f"Job {payload.job_id} does not exist.",
            )
        if job.machine_id != machine.id:
            raise ApiError(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                code="JOB_MACHINE_MISMATCH",
                message=(
                    f"Job {job.id} was performed on a different machine than "
                    f"{machine.asset_code}."
                ),
            )

    log = DieselLog(
        machine_id=machine.id,
        job_id=payload.job_id,
        filled_at=payload.filled_at,
        quantity_litres=payload.quantity_litres,
        cost_amount=payload.cost_amount,
        odometer_or_meter_hours=payload.odometer_or_meter_hours,
        recorded_by_user_id=current_user.id,
        notes=payload.notes,
    )
    session.add(log)
    session.commit()
    session.refresh(log)
    return log


@costs_router.get("/machines/{machine_id}/costs", response_model=MachineCostSummary)
def machine_costs(
    machine_id: uuid.UUID,
    from_at: datetime | None = Query(None),
    to_at: datetime | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Machine running-cost summary (admin/manager): diesel + maintenance +
    attributable spare parts (PLAN 5.13 definitions)."""
    machine = _get_machine_or_404(session, machine_id)

    def _range(column):
        conditions = []
        if from_at is not None:
            conditions.append(column >= from_at)
        if to_at is not None:
            conditions.append(column <= to_at)
        return conditions

    diesel_conditions = [DieselLog.machine_id == machine.id] + _range(DieselLog.filled_at)
    diesel_row = session.exec(
        select(
            func.coalesce(func.sum(DieselLog.quantity_litres), 0),
            func.coalesce(func.sum(DieselLog.cost_amount), 0),
            func.count(),
        ).where(*diesel_conditions)
    ).one()

    maintenance_conditions = [MaintenanceRecord.machine_id == machine.id] + _range(
        MaintenanceRecord.performed_at
    )
    maintenance_row = session.exec(
        select(
            func.coalesce(func.sum(MaintenanceRecord.cost_amount), 0),
            func.count(),
        ).where(*maintenance_conditions)
    ).one()

    parts_conditions = [Breakdown.machine_id == machine.id] + _range(
        Breakdown.reported_at
    )
    parts_cost = (
        session.exec(
            select(
                func.coalesce(
                    func.sum(
                        SparePartUsage.unit_cost_snapshot * SparePartUsage.quantity_used
                    ),
                    0,
                )
            )
            .join(Breakdown, Breakdown.id == SparePartUsage.breakdown_id)
            .where(*parts_conditions)
        ).one()
        or Decimal("0.00")
    )

    total = (diesel_row[1] or Decimal("0")) + (
        maintenance_row[0] or Decimal("0")
    ) + parts_cost

    return MachineCostSummary(
        machine_id=machine.id,
        asset_code=machine.asset_code,
        name=machine.name,
        from_at=from_at,
        to_at=to_at,
        diesel_litres=diesel_row[0],
        diesel_cost=diesel_row[1],
        diesel_entries=diesel_row[2],
        maintenance_cost=maintenance_row[0],
        maintenance_records=maintenance_row[1],
        spare_parts_cost=parts_cost,
        total_running_cost=total,
    )
