import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.api.deps import get_current_user, require_roles
from app.api.v1.endpoints.farmers import _get_village_or_422
from app.core.errors import ApiError
from app.db.session import get_session
from app.models.fleet import Machine
from app.models.service import RentalService
from app.models.user import User, UserRole
from app.models.village import Village
from app.schemas.common import Page, PaginationDep
from app.schemas.machine import (
    MachineCreate,
    MachineRead,
    MachineType,
    MachineUpdate,
    MachineStatus,
)

router = APIRouter()


def _get_machine_or_404(session: Session, machine_id: uuid.UUID) -> Machine:
    machine = session.get(Machine, machine_id)
    if machine is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="MACHINE_NOT_FOUND",
            message=f"Machine {machine_id} does not exist.",
        )
    return machine


def _already_exists_error(asset_code: str) -> ApiError:
    return ApiError(
        status_code=status.HTTP_409_CONFLICT,
        code="MACHINE_ALREADY_EXISTS",
        message=f"A machine with asset code '{asset_code}' already exists.",
    )


def _get_service_or_422(session: Session, service_id: uuid.UUID) -> RentalService:
    """Payload-referenced service must exist (422, not 404 - payload FK rule)."""
    service = session.get(RentalService, service_id)
    if service is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="SERVICE_NOT_FOUND",
            message=f"Rental service {service_id} does not exist.",
        )
    return service


def _validate_references(
    session: Session, changes: dict, machine: Machine
) -> None:
    if "compatible_service_id" in changes and changes["compatible_service_id"] != machine.compatible_service_id:
        if changes["compatible_service_id"] is not None:
            _get_service_or_422(session, changes["compatible_service_id"])
    if "village_id" in changes and changes["village_id"] != machine.village_id:
        if changes["village_id"] is not None:
            _get_village_or_422(session, changes["village_id"])


@router.get("", response_model=Page[MachineRead])
def list_machines(
    pagination: PaginationDep,
    machine_type: MachineType | None = Query(None),
    machine_status: MachineStatus | None = Query(None, alias="status"),
    village_id: uuid.UUID | None = Query(None),
    service_id: uuid.UUID | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """List/filter machines (any authenticated staff user)."""
    conditions = []
    if machine_type is not None:
        conditions.append(Machine.machine_type == machine_type)
    if machine_status is not None:
        conditions.append(Machine.status == machine_status)
    if village_id is not None:
        conditions.append(Machine.village_id == village_id)
    if service_id is not None:
        conditions.append(Machine.compatible_service_id == service_id)

    total = session.exec(
        select(func.count()).select_from(Machine).where(*conditions)
    ).one()
    machines = session.exec(
        select(Machine)
        .where(*conditions)
        .order_by(Machine.asset_code)
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()

    village_ids = {m.village_id for m in machines if m.village_id}
    villages = {
        v.id: v.name
        for v in session.exec(
            select(Village).where(Village.id.in_(village_ids))
        ).all()
    } if village_ids else {}

    items = []
    for m in machines:
        item = MachineRead.model_validate(m)
        if m.village_id:
            item.village_name = villages.get(m.village_id, "")
        items.append(item)
    return Page[MachineRead](
        items=items,
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post("", response_model=MachineRead, status_code=status.HTTP_201_CREATED)
def create_machine(
    payload: MachineCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Register a machine (admin/manager)."""
    if payload.compatible_service_id is not None:
        _get_service_or_422(session, payload.compatible_service_id)
    if payload.village_id is not None:
        _get_village_or_422(session, payload.village_id)

    existing = session.exec(
        select(Machine).where(Machine.asset_code == payload.asset_code)
    ).first()
    if existing is not None:
        raise _already_exists_error(payload.asset_code)

    machine = Machine(
        asset_code=payload.asset_code,
        name=payload.name,
        machine_type=payload.machine_type,
        compatible_service_id=payload.compatible_service_id,
        make_model=payload.make_model,
        current_meter_hours=payload.current_meter_hours,
        status=payload.status,
        next_service_due_hours=payload.next_service_due_hours,
        village_id=payload.village_id,
    )
    session.add(machine)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise _already_exists_error(payload.asset_code) from None
    session.refresh(machine)
    return machine


@router.get("/{machine_id}", response_model=MachineRead)
def get_machine(
    machine_id: uuid.UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    return _get_machine_or_404(session, machine_id)


@router.patch("/{machine_id}", response_model=MachineRead)
def update_machine(
    machine_id: uuid.UUID,
    payload: MachineUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.MECHANIC)
    ),
):
    """Update machine details/status (admin/manager/mechanic - PLAN 5.4)."""
    machine = _get_machine_or_404(session, machine_id)

    changes = payload.model_dump(exclude_unset=True)
    _validate_references(session, changes, machine)

    if changes:
        for key, value in changes.items():
            setattr(machine, key, value)
        machine.updated_at = datetime.now(timezone.utc)
        session.add(machine)
        session.commit()
        session.refresh(machine)
    return machine
