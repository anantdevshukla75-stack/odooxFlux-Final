import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, status
from sqlalchemy import func
from sqlmodel import Session, select

from app.api.deps import require_roles
from app.api.v1.endpoints.farmers import _get_village_or_422
from app.core.errors import ApiError
from app.db.session import get_session
from app.models.fleet import Operator
from app.models.user import User, UserRole
from app.schemas.common import Page, PaginationDep
from app.schemas.operator import OperatorCreate, OperatorRead, OperatorUpdate

router = APIRouter()


def _get_operator_or_404(session: Session, operator_id: uuid.UUID) -> Operator:
    operator = session.get(Operator, operator_id)
    if operator is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="OPERATOR_NOT_FOUND",
            message=f"Operator {operator_id} does not exist.",
        )
    return operator


@router.get("", response_model=Page[OperatorRead])
def list_operators(
    pagination: PaginationDep,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """List operators (admin/manager only - PLAN 5.4)."""
    total = session.exec(select(func.count()).select_from(Operator)).one()
    operators = session.exec(
        select(Operator)
        .order_by(Operator.full_name)
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[OperatorRead](
        items=[OperatorRead.model_validate(o) for o in operators],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post("", response_model=OperatorRead, status_code=status.HTTP_201_CREATED)
def create_operator(
    payload: OperatorCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
):
    """Create an operator (admin only)."""
    if payload.home_village_id is not None:
        _get_village_or_422(session, payload.home_village_id)

    operator = Operator(
        full_name=payload.full_name,
        phone=payload.phone,
        status=payload.status,
        hourly_rate=payload.hourly_rate,
        home_village_id=payload.home_village_id,
    )
    session.add(operator)
    session.commit()
    session.refresh(operator)
    return operator


@router.patch("/{operator_id}", response_model=OperatorRead)
def update_operator(
    operator_id: uuid.UUID,
    payload: OperatorUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Update operator details/status (admin/manager)."""
    operator = _get_operator_or_404(session, operator_id)

    changes = payload.model_dump(exclude_unset=True)
    if (
        "home_village_id" in changes
        and changes["home_village_id"] != operator.home_village_id
        and changes["home_village_id"] is not None
    ):
        _get_village_or_422(session, changes["home_village_id"])

    if changes:
        for key, value in changes.items():
            setattr(operator, key, value)
        operator.updated_at = datetime.now(timezone.utc)
        session.add(operator)
        session.commit()
        session.refresh(operator)
    return operator
