import uuid

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func
from sqlmodel import Session, select

from app.api.deps import get_current_user, require_roles
from app.db.session import get_session
from app.models.farmer import Farmer
from app.models.invoice import Invoice, InvoiceItem, Payment
from app.models.reporting import AuditLog
from app.models.user import User, UserRole
from app.schemas.common import Page, PaginationDep
from app.schemas.invoice import (
    InvoiceCreate,
    InvoiceDetail,
    InvoiceItemRead,
    InvoiceRead,
    PaymentCreate,
    PaymentRead,
    ReminderCreate,
    ReminderEntry,
    ReminderLogged,
)
from app.services import billing_service

router = APIRouter()
payments_router = APIRouter()


@router.get("", response_model=Page[InvoiceRead])
def list_invoices(
    pagination: PaginationDep,
    farmer_id: uuid.UUID | None = Query(None),
    invoice_status: str | None = Query(None, alias="status"),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """List/filter invoices (admin/manager)."""
    conditions = []
    if farmer_id is not None:
        conditions.append(Invoice.farmer_id == farmer_id)
    if invoice_status is not None:
        conditions.append(Invoice.status == invoice_status)

    total = session.exec(
        select(func.count()).select_from(Invoice).where(*conditions)
    ).one()
    invoices = session.exec(
        select(Invoice)
        .where(*conditions)
        .order_by(Invoice.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[InvoiceRead](
        items=[InvoiceRead.model_validate(i) for i in invoices],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.post("", response_model=InvoiceRead)
def create_invoice(
    payload: InvoiceCreate,
    response: Response,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Generate an invoice from a completed job (admin/manager). Retry-safe:
    returns the existing invoice (200) instead of creating a duplicate (201)."""
    invoice, created = billing_service.create_invoice_from_booking(
        session, payload.booking_id, current_user
    )
    if created:
        response.status_code = status.HTTP_201_CREATED
    return invoice


@router.get("/{invoice_id}", response_model=InvoiceDetail)
def get_invoice(
    invoice_id: uuid.UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Invoice detail with farmer name, line items, payment history and the
    reminder copy-log (any staff user)."""
    invoice = billing_service.get_invoice_or_404(session, invoice_id)
    items = session.exec(
        select(InvoiceItem).where(InvoiceItem.invoice_id == invoice.id)
    ).all()
    payments = session.exec(
        select(Payment)
        .where(Payment.invoice_id == invoice.id)
        .order_by(Payment.paid_at)
    ).all()
    farmer = session.get(Farmer, invoice.farmer_id)
    reminder_rows = session.exec(
        select(AuditLog)
        .where(
            AuditLog.entity_type == "invoice",
            AuditLog.entity_id == invoice.id,
            AuditLog.action == "update",
        )
        .order_by(AuditLog.created_at.desc())
    ).all()
    detail = InvoiceDetail.model_validate(invoice)
    detail.farmer_name = farmer.full_name if farmer else ""
    detail.items = [InvoiceItemRead.model_validate(i) for i in items]
    detail.payments = [PaymentRead.model_validate(p) for p in payments]
    detail.reminders = [
        ReminderEntry(
            message=row.after_data.get("reminder_message", "") if row.after_data else "",
            method=row.after_data.get("method") if row.after_data else None,
            created_at=row.created_at,
            actor_user_id=row.actor_user_id,
        )
        for row in reminder_rows
        if row.after_data and "reminder_message" in row.after_data
    ]
    return detail


@router.post("/{invoice_id}/issue", response_model=InvoiceRead)
def issue_invoice(
    invoice_id: uuid.UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Issue a draft invoice (admin/manager)."""
    invoice = billing_service.get_invoice_or_404(session, invoice_id)
    return billing_service.issue_invoice(session, invoice, current_user)


@router.post(
    "/{invoice_id}/payments", response_model=PaymentRead, status_code=201
)
def record_payment(
    invoice_id: uuid.UUID,
    payload: PaymentCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Record a cash/UPI payment (admin/manager). Balances are recomputed
    transactionally; overpayment is rejected."""
    return billing_service.record_payment(session, invoice_id, payload, current_user)


@router.post("/{invoice_id}/reminders", response_model=ReminderLogged)
def log_reminder(
    invoice_id: uuid.UUID,
    payload: ReminderCreate,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Log a reminder message (admin/manager). The backend only records the
    staff action - it never implies delivery (AGENT.md 1.4)."""
    invoice = billing_service.get_invoice_or_404(session, invoice_id)
    billing_service.log_reminder(session, invoice, payload, current_user)
    return ReminderLogged(logged=True, message=payload.message)


@payments_router.get("/payments", response_model=Page[PaymentRead])
def list_payments(
    pagination: PaginationDep,
    invoice_id: uuid.UUID | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.MANAGER)),
):
    """Payment history (admin/manager)."""
    conditions = []
    if invoice_id is not None:
        conditions.append(Payment.invoice_id == invoice_id)
    total = session.exec(
        select(func.count()).select_from(Payment).where(*conditions)
    ).one()
    payments = session.exec(
        select(Payment)
        .where(*conditions)
        .order_by(Payment.paid_at.desc())
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[PaymentRead](
        items=[PaymentRead.model_validate(p) for p in payments],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )
