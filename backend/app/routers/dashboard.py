from collections import Counter, defaultdict
from datetime import datetime, time, timedelta

from fastapi import APIRouter
from sqlalchemy import select

from ..config import get_settings
from ..deps import DB, Admin, Staff
from ..models import Appointment, AppointmentStatus, AuditEvent, Invoice, InvoiceStatus, Patient, Role, User, clinic_now
from ..serializers import appointment_out

router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/dashboard")
def overview(db: DB, _: Staff) -> dict:
    settings = get_settings()
    now = clinic_now()
    today = now.date()
    day_start = datetime.combine(today, time.min)
    month_start = day_start.replace(day=1)
    prev_month_start = (month_start - timedelta(days=1)).replace(day=1)

    window = list(
        db.scalars(
            select(Appointment).where(
                Appointment.starts_at >= day_start - timedelta(days=30),
                Appointment.starts_at < day_start + timedelta(days=14),
            )
        )
    )
    todays = sorted((a for a in window if a.starts_at.date() == today), key=lambda a: a.starts_at)
    past = [a for a in window if a.starts_at < now and a.status != AppointmentStatus.cancelled]
    no_shows = sum(a.status == AppointmentStatus.no_show for a in past)

    invoices = list(
        db.scalars(select(Invoice).where(Invoice.issued_at >= prev_month_start, Invoice.status != InvoiceStatus.void))
    )
    paid = [i for i in invoices if i.status == InvoiceStatus.paid and i.paid_at]
    revenue_month = round(sum(i.total for i in paid if i.paid_at >= month_start), 2)
    same_point_last_month = prev_month_start + (now - month_start)  # compare month-to-date like for like
    revenue_prev = round(sum(i.total for i in paid if prev_month_start <= i.paid_at < same_point_last_month), 2)

    per_day = Counter(a.starts_at.date() for a in window if a.status != AppointmentStatus.cancelled)
    days = [today - timedelta(days=i) for i in range(13, -1, -1)]
    by_service: dict[str, float] = defaultdict(float)
    for inv in paid:
        if inv.paid_at >= month_start - timedelta(days=60):
            for item in inv.items:
                by_service[item["description"]] += item["quantity"] * item["unit_price"]

    doctors = list(db.scalars(select(User).where(User.role == Role.doctor, User.active)))
    availability = []
    for d in doctors:
        mine = [a for a in todays if a.doctor_id == d.id and a.status != AppointmentStatus.cancelled]
        current = next((a for a in mine if a.status == AppointmentStatus.in_progress), None)
        booked = sum((a.ends_at - a.starts_at).seconds for a in mine) / 60
        capacity = (settings.closing_hour - settings.opening_hour) * 60
        nxt = next((a for a in mine if a.starts_at > now and a.status == AppointmentStatus.scheduled), None)
        availability.append(
            {
                "id": d.id,
                "name": d.name,
                "specialty": d.specialty,
                "color": d.color,
                "status": "with_patient" if current else "available",
                "utilization": round(100 * booked / capacity),
                "appointments_today": len(mine),
                "next": nxt.starts_at.isoformat() if nxt else None,
            }
        )

    queue = [a for a in todays if a.status in (AppointmentStatus.checked_in, AppointmentStatus.in_progress)]
    queue.sort(key=lambda a: (a.status != AppointmentStatus.in_progress, a.checked_in_at or a.starts_at))
    return {
        "clinic": settings.clinic_name,
        "currency": settings.currency,
        "kpis": {
            "appointments_today": sum(a.status != AppointmentStatus.cancelled for a in todays),
            "completed_today": sum(a.status == AppointmentStatus.completed for a in todays),
            "patients_total": db.query(Patient).count(),
            "new_patients_month": db.query(Patient).filter(Patient.created_at >= month_start).count(),
            "revenue_month": revenue_month,
            "revenue_change": round(100 * (revenue_month - revenue_prev) / revenue_prev, 1) if revenue_prev else None,
            "no_show_rate": round(100 * no_shows / len(past), 1) if past else 0.0,
            "outstanding": round(sum(i.total for i in invoices if i.status == InvoiceStatus.unpaid), 2),
        },
        "appointments_per_day": [{"date": d.isoformat(), "count": per_day.get(d, 0)} for d in days],
        "revenue_by_service": sorted(
            ({"service": k, "revenue": round(v, 2)} for k, v in by_service.items()), key=lambda r: -r["revenue"]
        ),
        "queue": [
            appointment_out(a).model_dump()
            | {"waiting_min": int((now - (a.checked_in_at or a.starts_at)).total_seconds() // 60)}
            for a in queue
        ],
        "today": [appointment_out(a).model_dump() for a in todays],
        "doctors": availability,
    }


@router.get("/audit")
def audit_log(db: DB, _: Admin, limit: int = 50) -> list[dict]:
    events = db.scalars(select(AuditEvent).order_by(AuditEvent.at.desc(), AuditEvent.id.desc()).limit(min(limit, 500)))
    return [
        {"user": e.user.name, "action": e.action, "entity": e.entity, "entity_id": e.entity_id, "at": e.at.isoformat()}
        for e in events
    ]
