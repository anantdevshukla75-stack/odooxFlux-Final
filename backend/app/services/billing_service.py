"""Billing business logic (PLAN.md 9.2 payment recording + 5.11).

Financial invariants enforced here (PLAN.md 4.3F):
- line totals, subtotal and total are ALWAYS server-computed;
- payment amount must be positive and cannot exceed the balance
  (no overpayment/credit handling is designed);
- amount_paid / balance_due are recomputed transactionally under a row lock
  on the invoice;
- payments are append-only (corrections need a reversal workflow, not deletes).
"""

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP

from fastapi import status
from sqlalchemy import func, text
from sqlmodel import Session, select

from app.core.errors import ApiError
from app.models.booking import Booking
from app.models.field import FarmerField
from app.models.invoice import Invoice, InvoiceItem, Payment
from app.models.job import Job
from app.models.service import RentalService
from app.models.user import User
from app.schemas.invoice import PaymentCreate, ReminderCreate
from app.services.booking_service import log_audit

MONEY = Decimal("0.01")
PAYABLE_STATUSES = ("issued", "partially_paid")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def get_invoice_or_404(session: Session, invoice_id: uuid.UUID) -> Invoice:
    invoice = session.get(Invoice, invoice_id)
    if invoice is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="INVOICE_NOT_FOUND",
            message=f"Invoice {invoice_id} does not exist.",
        )
    return invoice


def generate_invoice_number(session: Session) -> str:
    seq = session.execute(text("SELECT nextval('invoice_number_seq')")).scalar_one()
    return f"INV-{_now().year}-{seq:04d}"


def create_invoice_from_booking(
    session: Session, booking_id: uuid.UUID, actor: User
) -> tuple[Invoice, bool]:
    """Invoice a booking's completed job. Returns (invoice, created) - a
    retry for the same booking returns the existing invoice (no duplicates)."""
    booking = session.get(Booking, booking_id)
    if booking is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="BOOKING_NOT_FOUND",
            message=f"Booking {booking_id} does not exist.",
        )

    existing = session.exec(
        select(Invoice).where(Invoice.booking_id == booking_id)
    ).first()
    if existing is not None:
        return existing, False

    job = session.exec(select(Job).where(Job.booking_id == booking_id)).first()
    if job is None or job.status != "completed" or job.billable_quantity is None:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="JOB_NOT_COMPLETED",
            message="Only bookings with a completed, confirmed job can be invoiced.",
        )

    service = session.get(RentalService, booking.rental_service_id)
    rate = booking.agreed_rate if booking.agreed_rate is not None else service.base_rate
    field = session.get(FarmerField, booking.field_id)

    line_total = (job.billable_quantity * rate).quantize(MONEY, ROUND_HALF_UP)
    invoice = Invoice(
        invoice_number=generate_invoice_number(session),
        farmer_id=booking.farmer_id,
        booking_id=booking.id,
        issued_at=_now(),
        subtotal=line_total,
        discount_amount=Decimal("0.00"),
        adjustment_amount=Decimal("0.00"),
        total_amount=line_total,
        amount_paid=Decimal("0.00"),
        balance_due=line_total,
        status="draft",
    )
    session.add(invoice)
    session.flush()  # populate invoice.id for the line item
    item = InvoiceItem(
        invoice_id=invoice.id,
        job_id=job.id,
        description=f"{service.name} - {field.name if field else 'field'}",
        quantity=job.billable_quantity,
        unit=service.billing_unit,
        rate=rate,
        line_total=line_total,
    )
    session.add(item)
    log_audit(
        session,
        actor=actor,
        entity_type="invoice",
        entity_id=invoice.id,
        action="create",
        after_data={
            "invoice_number": invoice.invoice_number,
            "total_amount": float(invoice.total_amount),
            "booking_id": str(booking.id),
        },
    )
    session.commit()
    session.refresh(invoice)
    return invoice, True


def issue_invoice(session: Session, invoice: Invoice, actor: User) -> Invoice:
    if invoice.status != "draft":
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=f"Invoice is {invoice.status}; only drafts can be issued.",
        )
    before = invoice.status
    invoice.status = "issued"
    invoice.issued_at = _now()
    invoice.updated_at = _now()
    log_audit(
        session,
        actor=actor,
        entity_type="invoice",
        entity_id=invoice.id,
        action="status_change",
        before_data={"status": before},
        after_data={"status": "issued"},
    )
    session.commit()
    session.refresh(invoice)
    return invoice


def record_payment(
    session: Session, invoice_id: uuid.UUID, payload: PaymentCreate, actor: User
) -> Payment:
    """Insert an append-only payment and recompute balances under a row lock
    so concurrent payments cannot overpay or corrupt the balance."""
    invoice = session.exec(
        select(Invoice).where(Invoice.id == invoice_id).with_for_update()
    ).first()
    if invoice is None:
        raise ApiError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="INVOICE_NOT_FOUND",
            message=f"Invoice {invoice_id} does not exist.",
        )
    if invoice.status == "draft":
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVOICE_NOT_ISSUED",
            message="Issue the invoice before recording payments.",
        )
    if invoice.status not in PAYABLE_STATUSES:
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_STATUS_TRANSITION",
            message=f"Invoice is {invoice.status}; no further payments are expected.",
        )
    if payload.amount > invoice.balance_due:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="PAYMENT_EXCEEDS_BALANCE",
            message=(
                f"Payment {payload.amount} exceeds the outstanding balance "
                f"{invoice.balance_due}."
            ),
        )

    payment = Payment(
        invoice_id=invoice.id,
        farmer_id=invoice.farmer_id,
        amount=payload.amount,
        method=payload.method,
        reference_number=payload.reference_number,
        paid_at=payload.paid_at or _now(),
        received_by_user_id=actor.id,
        notes=payload.notes,
    )
    session.add(payment)
    session.flush()

    total_paid = (
        session.exec(
            select(func.sum(Payment.amount)).where(Payment.invoice_id == invoice.id)
        ).one()
        or Decimal("0")
    )
    invoice.amount_paid = total_paid
    invoice.balance_due = (invoice.total_amount - total_paid).quantize(MONEY)
    invoice.status = "paid" if invoice.balance_due == 0 else "partially_paid"
    invoice.updated_at = _now()
    log_audit(
        session,
        actor=actor,
        entity_type="invoice",
        entity_id=invoice.id,
        action="payment",
        after_data={
            "amount": float(payload.amount),
            "method": payload.method,
            "amount_paid": float(invoice.amount_paid),
            "balance_due": float(invoice.balance_due),
            "status": invoice.status,
        },
    )
    session.commit()
    session.refresh(payment)
    return payment


def log_reminder(
    session: Session, invoice: Invoice, payload: ReminderCreate, actor: User
) -> ReminderCreate:
    """Reminder log = audit trail entry. The backend never marks a message as
    delivered; the staff member records the copy/send action themselves."""
    log_audit(
        session,
        actor=actor,
        entity_type="invoice",
        entity_id=invoice.id,
        action="update",
        after_data={"reminder_message": payload.message, "method": payload.method},
    )
    session.commit()
    return payload
