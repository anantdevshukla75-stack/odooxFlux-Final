import uuid
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.api.deps import get_current_user, require_roles
from app.core.errors import ApiError
from app.db.session import get_session
from app.models.fleet import Machine
from app.models.maintenance import Breakdown, MaintenanceRecord, SparePart, SparePartUsage
from app.models.user import User, UserRole
from app.schemas.common import Page, PaginationDep
from app.schemas.maintenance import (
    BreakdownCreate,
    BreakdownRead,
    BreakdownUpdate,
    MaintenanceRecordCreate,
    MaintenanceRecordRead,
    SparePartCreate,
    SparePartRead,
    SparePartUsageCreate,
    SparePartUsageRead,
)
from app.services import maintenance_service

router = APIRouter()


@router.get("/maintenance", response_model=Page[MaintenanceRecordRead])
def list_maintenance(
    pagination: PaginationDep,
    machine_id: uuid.UUID | None = Query(None),
    service_type: str | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.MECHANIC)
    ),
):
    """List service records (admin/manager/mechanic - PLAN 5.10)."""
    conditions = []
    if machine_id is not None:
        conditions.append(MaintenanceRecord.machine_id == machine_id)
    if service_type is not None:
        conditions.append(MaintenanceRecord.service_type == service_type)
    total = session.exec(
        select(func.count()).select_from(MaintenanceRecord).where(*conditions)
    ).one()
    records = session.exec(
        select(MaintenanceRecord)
        .where(*conditions)
        .order_by(MaintenanceRecord.performed_at.desc())
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[MaintenanceRecordRead](
        items=[MaintenanceRecordRead.model_validate(m) for m in records],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post(
    "/machines/{machine_id}/maintenance",
    response_model=MaintenanceRecordRead,
    status_code=status.HTTP_201_CREATED,
)
def create_maintenance(
    machine_id: uuid.UUID,
    payload: MaintenanceRecordCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.MECHANIC)
    ),
):
    """Record a service (mechanic/manager per PLAN; admin has full access).
    If next_service_due_hours is provided, the machine's due marker syncs."""
    machine = session.get(Machine, machine_id)
    if machine is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="MACHINE_NOT_FOUND",
            message=f"Machine {machine_id} does not exist.",
        )
    record = MaintenanceRecord(
        machine_id=machine.id,
        service_type=payload.service_type,
        performed_at=payload.performed_at,
        meter_hours_at_service=payload.meter_hours_at_service,
        next_service_due_hours=payload.next_service_due_hours,
        cost_amount=payload.cost_amount,
        mechanic_notes=payload.mechanic_notes,
        performed_by_user_id=current_user.id,
        created_at=datetime.now(timezone.utc),
    )
    session.add(record)
    if payload.next_service_due_hours is not None:
        machine.next_service_due_hours = payload.next_service_due_hours
        machine.updated_at = datetime.now(timezone.utc)
    session.commit()
    session.refresh(record)
    return record


@router.get("/breakdowns", response_model=Page[BreakdownRead])
def list_breakdowns(
    pagination: PaginationDep,
    machine_id: uuid.UUID | None = Query(None),
    breakdown_status: str | None = Query(None, alias="status"),
    severity: str | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.MECHANIC)
    ),
):
    """List breakdowns (admin/manager/mechanic)."""
    conditions = []
    if machine_id is not None:
        conditions.append(Breakdown.machine_id == machine_id)
    if breakdown_status is not None:
        conditions.append(Breakdown.status == breakdown_status)
    if severity is not None:
        conditions.append(Breakdown.severity == severity)
    total = session.exec(
        select(func.count()).select_from(Breakdown).where(*conditions)
    ).one()
    breakdowns = session.exec(
        select(Breakdown)
        .where(*conditions)
        .order_by(Breakdown.reported_at.desc())
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[BreakdownRead](
        items=[BreakdownRead.model_validate(b) for b in breakdowns],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post("/breakdowns", response_model=BreakdownRead, status_code=status.HTTP_201_CREATED)
def report_breakdown(
    payload: BreakdownCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(
        require_roles(
            UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.MECHANIC
        )
    ),
):
    """Report a breakdown (operator/manager/mechanic per PLAN; admin full).
    The machine immediately becomes unavailable (`breakdown`)."""
    return maintenance_service.report_breakdown(
        session,
        machine_id=payload.machine_id,
        job_id=payload.job_id,
        description=payload.description,
        severity=payload.severity,
        actor=current_user,
    )


@router.patch("/breakdowns/{breakdown_id}", response_model=BreakdownRead)
def update_breakdown(
    breakdown_id: uuid.UUID,
    payload: BreakdownUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.MECHANIC)
    ),
):
    """Update repair status/severity/assignment (mechanic/manager per PLAN).
    Resolving returns the machine to service when nothing else holds it."""
    breakdown = maintenance_service.get_breakdown_or_404(session, breakdown_id)
    return maintenance_service.update_breakdown(session, breakdown, payload, current_user)


@router.get("/spare-parts", response_model=Page[SparePartRead])
def list_spare_parts(
    pagination: PaginationDep,
    low_stock: bool | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.MECHANIC)
    ),
):
    """Inventory list (mechanic/manager per PLAN; admin full). `low_stock=true`
    returns parts at or below their reorder level."""
    conditions = []
    if low_stock:
        conditions.append(SparePart.quantity_on_hand <= SparePart.reorder_level)
    total = session.exec(
        select(func.count()).select_from(SparePart).where(*conditions)
    ).one()
    parts = session.exec(
        select(SparePart)
        .where(*conditions)
        .order_by(SparePart.sku)
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[SparePartRead](
        items=[SparePartRead.model_validate(p) for p in parts],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post("/spare-parts", response_model=SparePartRead, status_code=status.HTTP_201_CREATED)
def create_spare_part(
    payload: SparePartCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MECHANIC)),
):
    """Create a part (admin/mechanic per PLAN 5.10)."""
    existing = session.exec(
        select(SparePart).where(SparePart.sku == payload.sku)
    ).first()
    if existing is not None:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="SPARE_PART_ALREADY_EXISTS",
            message=f"A spare part with SKU '{payload.sku}' already exists.",
        )
    now = datetime.now(timezone.utc)
    part = SparePart(
        sku=payload.sku,
        name=payload.name,
        quantity_on_hand=payload.quantity_on_hand,
        reorder_level=payload.reorder_level,
        unit=payload.unit,
        unit_cost=payload.unit_cost,
        created_at=now,
        updated_at=now,
    )
    session.add(part)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="SPARE_PART_ALREADY_EXISTS",
            message=f"A spare part with SKU '{payload.sku}' already exists.",
        ) from None
    session.refresh(part)
    return part


@router.post(
    "/breakdowns/{breakdown_id}/parts-used",
    response_model=SparePartUsageRead,
    status_code=status.HTTP_201_CREATED,
)
def record_parts_used(
    breakdown_id: uuid.UUID,
    payload: SparePartUsageCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MECHANIC)),
):
    """Record spare-part usage against a breakdown (mechanic per PLAN).
    Stock is checked and decremented transactionally; the unit cost is
    snapshotted at the time of use."""
    breakdown = maintenance_service.get_breakdown_or_404(session, breakdown_id)
    return maintenance_service.record_part_usage(session, breakdown, payload, current_user)
