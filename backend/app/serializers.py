from datetime import timedelta

from .models import Appointment, Invoice, InvoiceStatus, LabResult, Visit, clinic_now
from .schemas import AppointmentOut, InvoiceOut, LabOut, PrescriptionOut, VisitOut


def appointment_out(a: Appointment) -> AppointmentOut:
    return AppointmentOut(
        id=a.id,
        patient_id=a.patient_id,
        patient_name=a.patient.full_name,
        patient_mrn=a.patient.mrn,
        doctor_id=a.doctor_id,
        doctor_name=a.doctor.name,
        doctor_color=a.doctor.color,
        service=a.service.name,
        service_color=a.service.color,
        starts_at=a.starts_at,
        ends_at=a.ends_at,
        status=a.status,
        reason=a.reason,
        visit_id=a.visit.id if a.visit else None,
    )


def invoice_status(inv: Invoice) -> str:
    if inv.status == InvoiceStatus.unpaid and inv.due_at < clinic_now():
        return "overdue"
    return inv.status.value


def invoice_out(inv: Invoice) -> InvoiceOut:
    return InvoiceOut(
        id=inv.id,
        number=inv.number,
        patient_id=inv.patient_id,
        patient_name=inv.patient.full_name,
        issued_at=inv.issued_at,
        due_at=inv.due_at,
        items=inv.items,
        subtotal=inv.subtotal,
        discount=inv.discount,
        tax_rate=inv.tax_rate,
        total=inv.total,
        status=invoice_status(inv),
        paid_at=inv.paid_at,
        payment_method=inv.payment_method,
    )


def visit_out(v: Visit, invoice_id: int | None = None) -> VisitOut:
    return VisitOut(
        id=v.id,
        patient_id=v.patient_id,
        patient_name=v.patient.full_name,
        doctor_name=v.doctor.name,
        appointment_id=v.appointment_id,
        started_at=v.started_at,
        chief_complaint=v.chief_complaint,
        subjective=v.subjective,
        objective=v.objective,
        assessment=v.assessment,
        plan=v.plan,
        vitals=v.vitals,
        diagnoses=v.diagnoses,
        prescriptions=[PrescriptionOut.model_validate(p) for p in v.prescriptions],
        follow_up_days=v.follow_up_days,
        signed_at=v.signed_at,
        invoice_id=invoice_id,
    )


def lab_out(lab: LabResult) -> LabOut:
    return LabOut(
        id=lab.id,
        test=lab.test,
        value=lab.value,
        unit=lab.unit,
        low=lab.low,
        high=lab.high,
        flag=lab.flag,
        taken_at=lab.taken_at,
    )


DUE_DAYS = timedelta(days=14)
