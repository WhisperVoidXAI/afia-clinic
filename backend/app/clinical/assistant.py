"""Visit assistant: summarises a consultation and proposes safety checks and follow-ups.

The deterministic engine always runs (vitals, interactions, ICD suggestions, follow-up rules). When an
LLM is configured it additionally writes the narrative summaries; otherwise templates are used.
"""

import logging
from datetime import date

from pydantic import BaseModel

from . import DISCLAIMER
from .icd import suggest_icd
from .medications import check_interactions
from .provider import LLMError, OpenAICompatible
from .vitals import assess_vitals

log = logging.getLogger(__name__)


class VitalFlagOut(BaseModel):
    key: str
    level: str
    message: str


class InteractionOut(BaseModel):
    severity: str
    drugs: list[str]
    message: str


class AssistOut(BaseModel):
    clinician_summary: str
    patient_summary: str
    follow_ups: list[str]
    vital_flags: list[VitalFlagOut]
    derived_vitals: dict
    interactions: list[InteractionOut]
    icd_suggestions: list[dict]
    engine: str
    disclaimer: str = DISCLAIMER


def _sentence(text: str) -> str:
    text = " ".join(text.split())
    return text if not text or text.endswith((".", "!", "?")) else text + "."


def follow_up_rules(
    vitals_flags, interactions, diagnoses: list[dict], labs: list[dict], conditions: list[str]
) -> list[str]:
    items: list[str] = []
    keys = {f.key: f for f in vitals_flags}
    if "bp" in keys:
        if keys["bp"].level == "critical":
            items.append("Urgent: repeat BP now and assess for end-organ damage before discharge.")
        else:
            items.append("Recheck blood pressure in 2–4 weeks; advise home BP monitoring and reduced salt intake.")
    if "temperature" in keys:
        items.append("Return if fever persists beyond 3 days or new symptoms appear.")
    if "spo2" in keys:
        items.append("Low oxygen saturation — consider chest X-ray and same-day review.")
    if "glucose" in keys or any(d["code"].startswith("E11") for d in diagnoses) or "Type 2 diabetes" in conditions:
        items.append("Order HbA1c if not done in the last 3 months; review diet and foot care.")
    if any(d["code"] == "E78.5" for d in diagnoses):
        items.append("Repeat lipid profile in 6–12 weeks after lifestyle or statin changes.")
    for lab in labs:
        if lab["flag"] != "normal":
            items.append(
                f"Abnormal {lab['test']} ({lab['value']} {lab['unit']}, {lab['flag']}) — review and repeat if needed."
            )
    for inter in interactions:
        if inter.severity in {"allergy", "major"}:
            items.append(f"Review prescription: {', '.join(inter.drugs)} — {inter.message.lower()}.")
    if not items:
        items.append("Routine follow-up as needed; no red flags detected.")
    return list(dict.fromkeys(items))


def assist_visit(
    *,
    patient: dict,
    visit: dict,
    prescriptions: list[dict],
    labs: list[dict],
    llm: OpenAICompatible | None = None,
) -> AssistOut:
    derived, flags = assess_vitals(visit.get("vitals") or {})
    drugs = [p["drug"] for p in prescriptions] + list(patient.get("medications") or [])
    interactions = check_interactions(drugs, patient.get("allergies") or [])
    note_text = " ".join(visit.get(k, "") for k in ("chief_complaint", "subjective", "objective", "assessment", "plan"))
    icd = suggest_icd(note_text + " " + " ".join(patient.get("conditions") or []))
    diagnoses = visit.get("diagnoses") or []
    follow_ups = follow_up_rules(flags, interactions, diagnoses, labs, patient.get("conditions") or [])

    rx = "; ".join(f"{p['drug']} {p['dose']} {p['frequency']} for {p['duration_days']} days" for p in prescriptions)
    written = " ".join((visit.get("assessment") or "").split()).rstrip(".")
    dx = ", ".join(f"{d['label']} ({d['code']})" for d in diagnoses) or written or "no assessment recorded"
    flag_text = "; ".join(f.message for f in flags) or "vital signs within normal limits"
    age = patient.get("age")
    clinician = (
        f"{age}-year-old {patient.get('gender', '').lower()} presenting with "
        f"{(visit.get('chief_complaint') or 'no recorded complaint').lower()}. "
        f"{_sentence(visit.get('subjective', ''))} "
        f"Exam: {_sentence(visit.get('objective', '') or 'not documented')} Vitals: {flag_text}. "
        f"Assessment: {dx}. Plan: {_sentence(visit.get('plan', '') or 'not documented')}"
        + (f" Prescriptions: {rx}." if rx else "")
    ).strip()
    patient_summary = (
        f"Today you were seen for {(visit.get('chief_complaint') or 'a check-up').lower()}. "
        f"The doctor's assessment: {', '.join(d['label'] for d in diagnoses) or written or 'see your visit notes'}. "
        + (f"Your medicines: {rx}. " if rx else "")
        + "Next steps: "
        + " ".join(follow_ups[:3])
    )
    engine = "local"
    if llm is not None:
        try:
            data = llm.chat_json(
                [
                    {
                        "role": "system",
                        "content": (
                            "You are a clinical documentation assistant. Rewrite the structured visit into JSON "
                            "with keys 'clinician_summary' (concise, clinical, 3-5 sentences) and "
                            "'patient_summary' (plain language, warm, 3-4 sentences, no jargon). "
                            "Do not add facts that are not in the input."
                        ),
                    },
                    {"role": "user", "content": f"Clinician draft: {clinician}\nFollow-ups: {follow_ups}"},
                ]
            )
            clinician = data.get("clinician_summary") or clinician
            patient_summary = data.get("patient_summary") or patient_summary
            engine = llm.name
        except LLMError as exc:
            log.warning("LLM summary failed, using templates: %s", exc)

    return AssistOut(
        clinician_summary=" ".join(clinician.split()),
        patient_summary=" ".join(patient_summary.split()),
        follow_ups=follow_ups,
        vital_flags=[VitalFlagOut(**f.__dict__) for f in flags],
        derived_vitals=derived,
        interactions=[
            InteractionOut(severity=i.severity, drugs=list(i.drugs), message=i.message) for i in interactions
        ],
        icd_suggestions=icd,
        engine=engine,
    )


def patient_age(dob: date, on: date | None = None) -> int:
    on = on or date.today()
    return on.year - dob.year - ((on.month, on.day) < (dob.month, dob.day))
