from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, or_, select

from ..deps import DB, Staff, audit
from ..models import Appointment, AppointmentStatus, Invoice, Patient, Visit, clinic_now
from ..schemas import PatientIn, PatientPage, PatientProfile, PatientRow, PatientUpdate
from ..serializers import appointment_out, invoice_out, invoice_status, lab_out, visit_out

router = APIRouter(prefix="/api/patients", tags=["patients"])


def _status(created_at, last_visit, now) -> str:
    if (now - created_at).days <= 30:
        return "new"
    if last_visit is None or (now - last_visit).days > 365:
        return "inactive"
    return "active"


@router.get("", response_model=PatientPage)
def list_patients(
    db: DB,
    _: Staff,
    q: str | None = Query(default=None, max_length=80),
    status_filter: Literal["active", "new", "inactive"] | None = Query(default=None, alias="status"),
    sort: Literal["name", "recent", "age"] = "recent",
    page: int = Query(default=1, ge=1),
    size: int = Query(default=12, ge=1, le=100),
) -> PatientPage:
    now = clinic_now()
    last_visit = (
        select(Visit.patient_id, func.max(Visit.started_at).label("last")).group_by(Visit.patient_id).subquery()
    )
    next_appt = (
        select(Appointment.patient_id, func.min(Appointment.starts_at).label("next"))
        .where(Appointment.starts_at >= now, Appointment.status == AppointmentStatus.scheduled)
        .group_by(Appointment.patient_id)
        .subquery()
    )
    query = (
        select(Patient, last_visit.c.last, next_appt.c.next)
        .outerjoin(last_visit, last_visit.c.patient_id == Patient.id)
        .outerjoin(next_appt, next_appt.c.patient_id == Patient.id)
    )
    if q:
        like = f"%{q.strip()}%"
        query = query.where(
            or_(
                Patient.first_name.ilike(like),
                Patient.last_name.ilike(like),
                Patient.mrn.ilike(like),
                Patient.phone.ilike(like),
                (Patient.first_name + " " + Patient.last_name).ilike(like),
            )
        )
    rows = [
        PatientRow(
            id=p.id,
            mrn=p.mrn,
            name=p.full_name,
            gender=p.gender,
            age=p.age(now.date()),
            phone=p.phone,
            last_visit=last,
            next_appointment=nxt,
            conditions=p.conditions,
            allergies=p.allergies,
            status=_status(p.created_at, last, now),
        )
        for p, last, nxt in db.execute(query).all()
    ]
    if status_filter:
        rows = [r for r in rows if r.status == status_filter]
    keys = {
        "name": lambda r: r.name.lower(),
        "age": lambda r: r.age,
        "recent": lambda r: -(r.last_visit or now - timedelta(days=9999)).timestamp(),
    }
    rows.sort(key=keys[sort])
    start = (page - 1) * size
    return PatientPage(items=rows[start : start + size], total=len(rows), page=page, size=size)


@router.post("", response_model=PatientProfile, status_code=status.HTTP_201_CREATED)
def create_patient(body: PatientIn, db: DB, user: Staff) -> PatientProfile:
    if db.scalar(select(Patient.id).where(Patient.phone == body.phone, Patient.date_of_birth == body.date_of_birth)):
        raise HTTPException(status.HTTP_409_CONFLICT, "A patient with this phone and date of birth already exists")
    next_no = (db.scalar(select(func.max(Patient.id))) or 0) + 1
    patient = Patient(mrn=f"AF-{next_no:05d}", **body.model_dump())
    db.add(patient)
    db.flush()
    audit(db, user, "create", "patient", patient.id)
    db.commit()
    return get_patient(patient.id, db, user)


def _get(db, patient_id: int) -> Patient:
    patient = db.get(Patient, patient_id)
    if patient is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Patient not found")
    return patient


@router.get("/{patient_id}", response_model=PatientProfile)
def get_patient(patient_id: int, db: DB, user: Staff) -> PatientProfile:
    p = _get(db, patient_id)
    now = clinic_now()
    invoices = list(
        db.scalars(
            select(Invoice).where(Invoice.patient_id == p.id).order_by(Invoice.issued_at.desc(), Invoice.id.desc())
        )
    )
    invoice_by_visit = {i.visit_id: i.id for i in invoices if i.visit_id}
    vitals_history = [{"date": v.started_at.isoformat(), **v.vitals} for v in reversed(p.visits) if v.vitals]
    upcoming = sorted(
        (a for a in p.appointments if a.starts_at >= now and a.status == AppointmentStatus.scheduled),
        key=lambda a: a.starts_at,
    )
    audit(db, user, "view", "patient", p.id)
    db.commit()
    return PatientProfile(
        id=p.id,
        mrn=p.mrn,
        first_name=p.first_name,
        last_name=p.last_name,
        name=p.full_name,
        gender=p.gender,
        age=p.age(now.date()),
        date_of_birth=p.date_of_birth,
        phone=p.phone,
        email=p.email,
        blood_type=p.blood_type,
        address=p.address,
        emergency_contact=p.emergency_contact,
        insurance=p.insurance,
        allergies=p.allergies,
        conditions=p.conditions,
        medications=p.medications,
        latest_vitals=vitals_history[-1] if vitals_history else {},
        vitals_history=vitals_history[-12:],
        visits=[visit_out(v, invoice_by_visit.get(v.id)) for v in p.visits],
        labs=[lab_out(lab) for lab in p.labs],
        upcoming=[appointment_out(a) for a in upcoming],
        invoices=[invoice_out(i) for i in invoices],
        balance_due=round(sum(i.total for i in invoices if invoice_status(i) in {"unpaid", "overdue"}), 2),
    )


@router.patch("/{patient_id}", response_model=PatientProfile)
def update_patient(patient_id: int, body: PatientUpdate, db: DB, user: Staff) -> PatientProfile:
    patient = _get(db, patient_id)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(patient, key, value)
    audit(db, user, "update", "patient", patient.id)
    db.commit()
    return get_patient(patient.id, db, user)
