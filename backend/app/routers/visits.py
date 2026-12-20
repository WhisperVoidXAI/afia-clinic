from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from ..clinical.assistant import AssistOut, assist_visit
from ..clinical.icd import suggest_icd
from ..clinical.medications import DRUG_CLASSES, check_interactions
from ..clinical.provider import get_llm
from ..config import get_settings
from ..deps import DB, Clinician, Staff, audit
from ..models import AppointmentStatus, Invoice, Prescription, Role, Visit, clinic_now
from ..schemas import AssistIn, VisitOut, VisitUpdate
from ..serializers import DUE_DAYS, lab_out, visit_out

router = APIRouter(prefix="/api", tags=["visits"])


def _get(db, visit_id: int) -> Visit:
    visit = db.get(Visit, visit_id)
    if visit is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Visit not found")
    return visit


def _invoice_id(db, visit_id: int) -> int | None:
    return db.scalar(select(Invoice.id).where(Invoice.visit_id == visit_id))


@router.get("/visits/{visit_id}", response_model=VisitOut)
def get_visit(visit_id: int, db: DB, user: Staff) -> VisitOut:
    visit = _get(db, visit_id)
    audit(db, user, "view", "visit", visit.id)
    db.commit()
    return visit_out(visit, _invoice_id(db, visit.id))


@router.put("/visits/{visit_id}", response_model=VisitOut)
def update_visit(visit_id: int, body: VisitUpdate, db: DB, user: Clinician) -> VisitOut:
    visit = _get(db, visit_id)
    if visit.signed_at:
        raise HTTPException(status.HTTP_409_CONFLICT, "Signed notes are locked; add an addendum instead")
    if user.role == Role.doctor and visit.doctor_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the treating doctor can edit this note")
    data = body.model_dump(exclude_unset=True, exclude={"prescriptions", "vitals", "diagnoses"})
    for key, value in data.items():
        setattr(visit, key, value)
    if body.vitals is not None:
        visit.vitals = body.vitals.model_dump(exclude_none=True)
    if body.diagnoses is not None:
        visit.diagnoses = [d.model_dump() for d in body.diagnoses]
    if body.prescriptions is not None:
        visit.prescriptions = [Prescription(**p.model_dump()) for p in body.prescriptions]
    audit(db, user, "update", "visit", visit.id)
    db.commit()
    db.refresh(visit)
    return visit_out(visit, _invoice_id(db, visit.id))


@router.post("/visits/{visit_id}/sign", response_model=VisitOut)
def sign_visit(visit_id: int, db: DB, user: Clinician) -> VisitOut:
    """Lock the note, complete the appointment and issue the invoice for the service."""
    visit = _get(db, visit_id)
    if visit.signed_at:
        raise HTTPException(status.HTTP_409_CONFLICT, "Visit already signed")
    if not visit.assessment.strip() or not visit.plan.strip():
        raise HTTPException(422, "Assessment and plan are required before signing")
    visit.signed_at = clinic_now()
    appt = visit.appointment
    if appt and appt.status != AppointmentStatus.completed:
        appt.status = AppointmentStatus.completed
    if appt and not _invoice_id(db, visit.id):
        settings = get_settings()
        next_no = (db.scalar(select(func.max(Invoice.id))) or 0) + 1
        db.add(
            Invoice(
                number=f"INV-{visit.signed_at:%Y}-{next_no:05d}",
                patient_id=visit.patient_id,
                visit_id=visit.id,
                issued_at=visit.signed_at,
                due_at=visit.signed_at + DUE_DAYS,
                tax_rate=settings.tax_rate,
                items=[{"description": appt.service.name, "quantity": 1, "unit_price": appt.service.price}],
            )
        )
    audit(db, user, "sign", "visit", visit.id)
    db.commit()
    db.refresh(visit)
    return visit_out(visit, _invoice_id(db, visit.id))


@router.post("/ai/visit-assist", response_model=AssistOut)
def visit_assist(body: AssistIn, db: DB, user: Clinician) -> AssistOut:
    visit = _get(db, body.visit_id)
    p = visit.patient
    audit(db, user, "ai_assist", "visit", visit.id)
    db.commit()
    return assist_visit(
        patient={
            "age": p.age(),
            "gender": p.gender,
            "allergies": p.allergies,
            "conditions": p.conditions,
            "medications": p.medications,
        },
        visit={
            "chief_complaint": visit.chief_complaint,
            "subjective": visit.subjective,
            "objective": visit.objective,
            "assessment": visit.assessment,
            "plan": visit.plan,
            "vitals": visit.vitals,
            "diagnoses": visit.diagnoses,
        },
        prescriptions=[
            {"drug": rx.drug, "dose": rx.dose, "frequency": rx.frequency, "duration_days": rx.duration_days}
            for rx in visit.prescriptions
        ],
        labs=[lab_out(lab).model_dump() for lab in p.labs[:6]],
        llm=get_llm(),
    )


@router.post("/ai/interactions")
def interactions(body: dict, _: Clinician) -> dict:
    drugs = [str(d) for d in body.get("drugs", [])][:30]
    allergies = [str(a) for a in body.get("allergies", [])][:30]
    return {"interactions": [i.__dict__ | {"drugs": list(i.drugs)} for i in check_interactions(drugs, allergies)]}


@router.get("/ai/icd")
def icd(q: str, _: Clinician) -> list[dict]:
    return suggest_icd(q, limit=6)


@router.get("/drugs")
def drugs(_: Staff) -> list[str]:
    return sorted(DRUG_CLASSES)
