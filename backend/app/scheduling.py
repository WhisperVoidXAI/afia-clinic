"""Appointment rules: opening hours, double-booking prevention, free slots and status transitions."""

from datetime import date, datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .models import Appointment, AppointmentStatus

ACTIVE = (
    AppointmentStatus.scheduled,
    AppointmentStatus.checked_in,
    AppointmentStatus.in_progress,
    AppointmentStatus.completed,
)

TRANSITIONS: dict[AppointmentStatus, set[AppointmentStatus]] = {
    AppointmentStatus.scheduled: {AppointmentStatus.checked_in, AppointmentStatus.cancelled, AppointmentStatus.no_show},
    AppointmentStatus.checked_in: {AppointmentStatus.in_progress, AppointmentStatus.cancelled},
    AppointmentStatus.in_progress: {AppointmentStatus.completed},
    AppointmentStatus.completed: set(),
    AppointmentStatus.cancelled: {AppointmentStatus.scheduled},
    AppointmentStatus.no_show: {AppointmentStatus.scheduled},
}


class SchedulingError(ValueError):
    pass


def can_transition(current: AppointmentStatus, target: AppointmentStatus) -> bool:
    return target in TRANSITIONS[current]


def validate_window(starts_at: datetime, ends_at: datetime) -> None:
    settings = get_settings()
    if ends_at <= starts_at:
        raise SchedulingError("The appointment must end after it starts")
    if starts_at.date() != ends_at.date():
        raise SchedulingError("Appointments cannot span midnight")
    if starts_at.weekday() == 4:  # Friday — weekly closing day
        raise SchedulingError("The clinic is closed on Fridays")
    opening, closing = time(settings.opening_hour), time(settings.closing_hour)
    if starts_at.time() < opening or ends_at.time() > closing:
        raise SchedulingError(f"Outside opening hours ({opening:%H:%M}–{closing:%H:%M})")


def conflicts(
    db: Session,
    *,
    doctor_id: int,
    patient_id: int,
    starts_at: datetime,
    ends_at: datetime,
    exclude_id: int | None = None,
) -> list[Appointment]:
    query = select(Appointment).where(
        Appointment.status.in_(ACTIVE),
        Appointment.starts_at < ends_at,
        Appointment.ends_at > starts_at,
        (Appointment.doctor_id == doctor_id) | (Appointment.patient_id == patient_id),
    )
    if exclude_id is not None:
        query = query.where(Appointment.id != exclude_id)
    return list(db.scalars(query))


def free_slots(db: Session, doctor_id: int, day: date, duration_min: int, now: datetime | None = None) -> list[str]:
    settings = get_settings()
    if day.weekday() == 4:
        return []
    start = datetime.combine(day, time(settings.opening_hour))
    end = datetime.combine(day, time(settings.closing_hour))
    busy = list(
        db.scalars(
            select(Appointment).where(
                Appointment.doctor_id == doctor_id,
                Appointment.status.in_(ACTIVE),
                Appointment.starts_at < end,
                Appointment.ends_at > start,
            )
        )
    )
    slots, step, length = [], timedelta(minutes=settings.slot_minutes), timedelta(minutes=duration_min)
    cursor = start
    while cursor + length <= end:
        if (now is None or cursor > now) and not any(
            a.starts_at < cursor + length and a.ends_at > cursor for a in busy
        ):
            slots.append(cursor.strftime("%H:%M"))
        cursor += step
    return slots
