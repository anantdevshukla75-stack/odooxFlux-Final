import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlmodel import Session, select

from app.api.deps import require_roles
from app.db.session import get_session
from app.models.reporting import OperatorPayRecord, SubsidyClaim
from app.models.user import User, UserRole
from app.schemas.common import Page, PaginationDep
from app.schemas.payroll import (
    OperatorPayRead,
    PayCalculateRequest,
    SubsidyClaimCreate,
    SubsidyClaimRead,
    SubsidyClaimUpdate,
)
from app.services import payroll_service

router = APIRouter()


@router.get("/operator-pay", response_model=Page[OperatorPayRead])
def list_operator_pay(
    pagination: PaginationDep,
    operator_id: uuid.UUID | None = Query(None),
    pay_status: str | None = Query(None, alias="status"),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """List pay records (admin/manager - PLAN 5.12)."""
    conditions = []
    if operator_id is not None:
        conditions.append(OperatorPayRecord.operator_id == operator_id)
    if pay_status is not None:
        conditions.append(OperatorPayRecord.status == pay_status)
    total = session.exec(
        select(func.count()).select_from(OperatorPayRecord).where(*conditions)
    ).one()
    records = session.exec(
        select(OperatorPayRecord)
        .where(*conditions)
        .order_by(OperatorPayRecord.period_start.desc())
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[OperatorPayRead](
        items=[OperatorPayRead.model_validate(r) for r in records],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post(
    "/operator-pay/calculate", response_model=OperatorPayRead, status_code=201
)
def calculate_pay(
    payload: PayCalculateRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Calculate an operator's period pay (admin/manager). Hours aggregate
    from completed jobs; the rate is snapshotted; amount is server-computed."""
    return payroll_service.calculate_pay(session, payload, current_user)


@router.post("/operator-pay/{record_id}/approve", response_model=OperatorPayRead)
def approve_pay(
    record_id: uuid.UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
):
    """Approve a pending pay record (admin only - PLAN 5.12)."""
    record = payroll_service.get_pay_record_or_404(session, record_id)
    return payroll_service.approve_pay(session, record, current_user)


@router.post("/operator-pay/{record_id}/mark-paid", response_model=OperatorPayRead)
def mark_pay_paid(
    record_id: uuid.UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
):
    """Record the payout of an approved pay record (admin only)."""
    record = payroll_service.get_pay_record_or_404(session, record_id)
    return payroll_service.mark_paid(session, record, current_user)


@router.get("/subsidy-claims", response_model=Page[SubsidyClaimRead])
def list_subsidy_claims(
    pagination: PaginationDep,
    claim_status: str | None = Query(None, alias="status"),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """List subsidy claims (admin/manager)."""
    conditions = []
    if claim_status is not None:
        conditions.append(SubsidyClaim.status == claim_status)
    total = session.exec(
        select(func.count()).select_from(SubsidyClaim).where(*conditions)
    ).one()
    claims = session.exec(
        select(SubsidyClaim)
        .where(*conditions)
        .order_by(SubsidyClaim.scheme_name)
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[SubsidyClaimRead](
        items=[SubsidyClaimRead.model_validate(c) for c in claims],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post("/subsidy-claims", response_model=SubsidyClaimRead, status_code=201)
def create_subsidy_claim(
    payload: SubsidyClaimCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
):
    """Create a claim (admin only - PLAN 5.12). expected_amount is computed
    server-side from purchase x percent - the app tracks the claim, it never
    submits to a government portal."""
    return payroll_service.create_claim(session, payload, current_user)


@router.patch("/subsidy-claims/{claim_id}", response_model=SubsidyClaimRead)
def update_subsidy_claim(
    claim_id: uuid.UUID,
    payload: SubsidyClaimUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
):
    """Update claim status/details (admin only). expected_amount recomputes
    on every change; `received` requires received_amount."""
    claim = payroll_service.get_claim_or_404(session, claim_id)
    return payroll_service.update_claim(session, claim, payload, current_user)
