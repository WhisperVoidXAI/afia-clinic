from typing import Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from ..deps import DB, Staff, audit
from ..models import Invoice, InvoiceStatus, clinic_now
from ..schemas import InvoiceOut, PaymentIn
from ..serializers import invoice_out, invoice_status

router = APIRouter(prefix="/api/invoices", tags=["billing"])


@router.get("")
def list_invoices(
    db: DB,
    _: Staff,
    status_filter: Literal["paid", "unpaid", "overdue", "void"] | None = Query(default=None, alias="status"),
    q: str | None = None,
) -> dict:
    newest_first = select(Invoice).order_by(Invoice.issued_at.desc(), Invoice.id.desc())
    invoices = [invoice_out(i) for i in db.scalars(newest_first)]
    summary = {
        "paid": round(sum(i.total for i in invoices if i.status == "paid"), 2),
        "outstanding": round(sum(i.total for i in invoices if i.status in {"unpaid", "overdue"}), 2),
        "overdue": round(sum(i.total for i in invoices if i.status == "overdue"), 2),
        "count": len(invoices),
    }
    if status_filter:
        invoices = [i for i in invoices if i.status == status_filter]
    if q:
        needle = q.lower()
        invoices = [i for i in invoices if needle in i.number.lower() or needle in i.patient_name.lower()]
    return {"summary": summary, "items": [i.model_dump() for i in invoices[:200]]}


def _get(db, invoice_id: int) -> Invoice:
    invoice = db.get(Invoice, invoice_id)
    if invoice is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Invoice not found")
    return invoice


@router.get("/{invoice_id}", response_model=InvoiceOut)
def get_invoice(invoice_id: int, db: DB, _: Staff) -> InvoiceOut:
    return invoice_out(_get(db, invoice_id))


@router.post("/{invoice_id}/pay", response_model=InvoiceOut)
def pay(invoice_id: int, body: PaymentIn, db: DB, user: Staff) -> InvoiceOut:
    invoice = _get(db, invoice_id)
    if invoice_status(invoice) not in {"unpaid", "overdue"}:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Invoice is {invoice_status(invoice)}")
    invoice.status, invoice.paid_at, invoice.payment_method = InvoiceStatus.paid, clinic_now(), body.method
    audit(db, user, "payment", "invoice", invoice.id)
    db.commit()
    return invoice_out(invoice)


@router.post("/{invoice_id}/void", response_model=InvoiceOut)
def void(invoice_id: int, db: DB, user: Staff) -> InvoiceOut:
    invoice = _get(db, invoice_id)
    if invoice.status == InvoiceStatus.paid:
        raise HTTPException(status.HTTP_409_CONFLICT, "Paid invoices cannot be voided; issue a refund instead")
    invoice.status = InvoiceStatus.void
    audit(db, user, "void", "invoice", invoice.id)
    db.commit()
    return invoice_out(invoice)
