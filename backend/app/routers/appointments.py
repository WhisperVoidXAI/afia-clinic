from datetime import date, datetime, timedelta

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from ..deps import DB, Staff, audit
from ..models import Appointment, AppointmentStatus, Patient, Role, Service, User, Visit, clinic_now
from ..scheduling import SchedulingError, can_transition, conflicts, free_slots, validate_window
from ..schemas import AppointmentIn, AppointmentOut, AppointmentUpdate, StatusIn
from ..serializers import appointment_out

router = APIRouter(prefix="/api", tags=["appointments"])


def _doctor(db, doctor_id: int) -> User:
    doctor = db.get(User, doctor_id)
    if doctor is None or doctor.role != Role.doctor:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Doctor not found")
    return doctor


def _check(db, *, doctor_id, patient_id, starts_at, ends_at, exclude_id=None) -> None:
    try:
        validate_window(starts_at, ends_at)
    except SchedulingError as exc:
        raise HTTPException(422, str(exc)) from exc
    clashes = conflicts(
        db, doctor_id=doctor_id, patient_id=patient_id, starts_at=starts_at, ends_at=ends_at, exclude_id=exclude_id
    )
    if clashes:
        who = "doctor" if any(c.doctor_id == doctor_id for c in clashes) else "patient"
        c = clashes[0]
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"The {who} already has an appointment {c.starts_at:%H:%M}–{c.ends_at:%H:%M}"
        )


@router.get("/appointments", response_model=list[AppointmentOut])
def list_appointments(
    db: DB,
    _: Staff,
    start: date | None = None,
    end: date | None = None,
    doctor_id: int | None = None,
    status_filter: AppointmentStatus | None = Query(default=None, alias="status"),
) -> list[AppointmentOut]:
    start = start or clinic_now().date()
    end = end or start + timedelta(days=7)
    query = select(Appointment).where(
        Appointment.starts_at >= datetime.combine(start, datetime.min.time()),
        Appointment.starts_at < datetime.combine(end, datetime.min.time()),
    )
    if doctor_id:
        query = query.where(Appointment.doctor_id == doctor_id)
    if status_filter:
        query = query.where(Appointment.status == status_filter)
    return [appointment_out(a) for a in db.scalars(query.order_by(Appointment.starts_at))]


@router.post("/appointments", response_model=AppointmentOut, status_code=status.HTTP_201_CREATED)
def book(body: AppointmentIn, db: DB, user: Staff) -> AppointmentOut:
    _doctor(db, body.doctor_id)
    service = db.get(Service, body.service_id)
    if db.get(Patient, body.patient_id) is None or service is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Patient or service not found")
    starts_at = body.starts_at.replace(tzinfo=None, second=0, microsecond=0)
    if starts_at < clinic_now() - timedelta(minutes=5):
        raise HTTPException(422, "Cannot book an appointment in the past")
    ends_at = starts_at + timedelta(minutes=service.duration_min)
    _check(db, doctor_id=body.doctor_id, patient_id=body.patient_id, starts_at=starts_at, ends_at=ends_at)
    appt = Appointment(
        patient_id=body.patient_id,
        doctor_id=body.doctor_id,
        service_id=service.id,
        starts_at=starts_at,
        ends_at=ends_at,
        reason=body.reason,
    )
    db.add(appt)
    db.flush()
    audit(db, user, "book", "appointment", appt.id)
    db.commit()
    db.refresh(appt)
    return appointment_out(appt)


def _get(db, appointment_id: int) -> Appointment:
    appt = db.get(Appointment, appointment_id)
    if appt is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Appointment not found")
    return appt


@router.patch("/appointments/{appointment_id}", response_model=AppointmentOut)
def reschedule(appointment_id: int, body: AppointmentUpdate, db: DB, user: Staff) -> AppointmentOut:
    appt = _get(db, appointment_id)
    if appt.status != AppointmentStatus.scheduled:
        raise HTTPException(status.HTTP_409_CONFLICT, "Only scheduled appointments can be changed")
    doctor_id = body.doctor_id or appt.doctor_id
    _doctor(db, doctor_id)
    starts_at = (body.starts_at or appt.starts_at).replace(tzinfo=None, second=0, microsecond=0)
    ends_at = starts_at + (appt.ends_at - appt.starts_at)
    _check(
        db, doctor_id=doctor_id, patient_id=appt.patient_id, starts_at=starts_at, ends_at=ends_at, exclude_id=appt.id
    )
    appt.doctor_id, appt.starts_at, appt.ends_at = doctor_id, starts_at, ends_at
    if body.reason is not None:
        appt.reason = body.reason
    audit(db, user, "reschedule", "appointment", appt.id)
    db.commit()
    db.refresh(appt)
    return appointment_out(appt)


@router.post("/appointments/{appointment_id}/status", response_model=AppointmentOut)
def change_status(appointment_id: int, body: StatusIn, db: DB, user: Staff) -> AppointmentOut:
    appt = _get(db, appointment_id)
    if not can_transition(appt.status, body.status):
        raise HTTPException(status.HTTP_409_CONFLICT, f"Cannot change from {appt.status.value} to {body.status.value}")
    if body.status == AppointmentStatus.in_progress and user.role == Role.receptionist:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only clinicians can start a consultation")
    if body.status == AppointmentStatus.completed and not (appt.visit and appt.visit.signed_at):
        raise HTTPException(status.HTTP_409_CONFLICT, "Sign the visit note to complete the appointment")
    appt.status = body.status
    if body.status == AppointmentStatus.checked_in:
        appt.checked_in_at = clinic_now()
    if body.status == AppointmentStatus.in_progress and appt.visit is None:
        db.add(
            Visit(
                patient_id=appt.patient_id,
                doctor_id=appt.doctor_id,
                appointment_id=appt.id,
                chief_complaint=appt.reason,
                started_at=clinic_now(),
            )
        )
    audit(db, user, f"status:{body.status.value}", "appointment", appt.id)
    db.commit()
    db.refresh(appt)
    return appointment_out(appt)


@router.get("/availability")
def availability(db: DB, _: Staff, doctor_id: int, day: date, service_id: int | None = None) -> dict:
    _doctor(db, doctor_id)
    service = db.get(Service, service_id) if service_id else None
    duration = service.duration_min if service else 20
    return {
        "doctor_id": doctor_id,
        "day": day.isoformat(),
        "duration_min": duration,
        "slots": free_slots(db, doctor_id, day, duration, now=clinic_now()),
    }
