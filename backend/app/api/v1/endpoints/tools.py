import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.api.deps import get_current_user, require_roles
from app.core.errors import ApiError
from app.db.session import get_session
from app.models.tool import Tool, ToolRental
from app.models.user import User, UserRole
from app.schemas.common import Page, PaginationDep
from app.schemas.tool import (
    ToolCreate,
    ToolRead,
    ToolRefund,
    ToolRentalCreate,
    ToolRentalRead,
    ToolReturn,
    ToolUpdate,
)
from app.services import tool_rental_service

router = APIRouter()
rentals_router = APIRouter()


@router.get("", response_model=Page[ToolRead])
def list_tools(
    pagination: PaginationDep,
    tool_status: str | None = Query(None, alias="status"),
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """List tools (any staff user)."""
    conditions = []
    if tool_status is not None:
        conditions.append(Tool.status == tool_status)
    total = session.exec(
        select(func.count()).select_from(Tool).where(*conditions)
    ).one()
    tools = session.exec(
        select(Tool)
        .where(*conditions)
        .order_by(Tool.asset_code)
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[ToolRead](
        items=[ToolRead.model_validate(t) for t in tools],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post("", response_model=ToolRead, status_code=status.HTTP_201_CREATED)
def create_tool(
    payload: ToolCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Register a tool (admin/manager)."""
    existing = session.exec(
        select(Tool).where(Tool.asset_code == payload.asset_code)
    ).first()
    if existing is not None:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="TOOL_ALREADY_EXISTS",
            message=f"A tool with asset code '{payload.asset_code}' already exists.",
        )
    tool = Tool(
        asset_code=payload.asset_code,
        name=payload.name,
        condition=payload.condition,
        daily_rate=payload.daily_rate,
        default_deposit=payload.default_deposit,
        status="available",
    )
    session.add(tool)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="TOOL_ALREADY_EXISTS",
            message=f"A tool with asset code '{payload.asset_code}' already exists.",
        ) from None
    session.refresh(tool)
    return tool


@router.patch("/{tool_id}", response_model=ToolRead)
def update_tool(
    tool_id: uuid.UUID,
    payload: ToolUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(
        require_roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.MECHANIC)
    ),
):
    """Update tool details/status (admin/manager/mechanic - PLAN 5.9)."""
    tool = tool_rental_service.get_tool_or_404(session, tool_id)
    changes = payload.model_dump(exclude_unset=True)
    if changes:
        for key, value in changes.items():
            setattr(tool, key, value)
        tool.updated_at = datetime.now(timezone.utc)
        session.add(tool)
        session.commit()
        session.refresh(tool)
    return tool


@rentals_router.post(
    "/tool-rentals", response_model=ToolRentalRead, status_code=201
)
def issue_tool(
    payload: ToolRentalCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Issue a tool to a farmer with a captured deposit (admin/manager)."""
    return tool_rental_service.issue_tool(session, payload, current_user)


@rentals_router.get("/tool-rentals", response_model=Page[ToolRentalRead])
def list_tool_rentals(
    pagination: PaginationDep,
    rental_status: str | None = Query(None, alias="status"),
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """List active/overdue/returned rentals (any staff user). Stale issued
    rentals are flipped to `overdue` on read (housekeeping)."""
    tool_rental_service.mark_overdue(session)
    conditions = []
    if rental_status is not None:
        conditions.append(ToolRental.status == rental_status)
    total = session.exec(
        select(func.count()).select_from(ToolRental).where(*conditions)
    ).one()
    rentals = session.exec(
        select(ToolRental)
        .where(*conditions)
        .order_by(ToolRental.issued_at.desc())
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[ToolRentalRead](
        items=[ToolRentalRead.model_validate(r) for r in rentals],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@rentals_router.get("/tool-rentals/{rental_id}", response_model=ToolRentalRead)
def get_tool_rental(
    rental_id: uuid.UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    tool_rental_service.mark_overdue(session)
    return tool_rental_service.get_rental_or_404(session, rental_id)


@rentals_router.post("/tool-rentals/{rental_id}/return", response_model=ToolRentalRead)
def return_tool(
    rental_id: uuid.UUID,
    payload: ToolReturn,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Record a return: the server computes late days, late charge
    (daily_rate x days) and the refund; damage is assessed by staff
    (admin/manager)."""
    rental = tool_rental_service.get_rental_or_404(session, rental_id)
    return tool_rental_service.return_tool(session, rental, payload, current_user)


@rentals_router.post("/tool-rentals/{rental_id}/refund", response_model=ToolRentalRead)
def refund_tool_rental(
    rental_id: uuid.UUID,
    payload: ToolRefund,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Record the deposit refund payout and close the rental (admin/manager)."""
    rental = tool_rental_service.get_rental_or_404(session, rental_id)
    return tool_rental_service.record_refund(session, rental, current_user, payload.notes)
