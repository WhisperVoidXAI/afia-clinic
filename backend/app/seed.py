"""Generate a realistic, deterministic demo clinic: staff, 140 patients, 2 months of visits and invoices."""

import random
from datetime import date, datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import (
    Appointment,
    AppointmentStatus,
    Invoice,
    InvoiceStatus,
    LabResult,
    Patient,
    Prescription,
    Role,
    Service,
    User,
    Visit,
    clinic_now,
)
from .security import hash_password

DEMO_PASSWORD = "afia12345"  # documented demo credential for local use only

DOCTORS = [
    ("Dr. Rana Haddad", "doctor@afia.dev", "Family Medicine", "teal"),
    ("Dr. Kareem Nassar", "kareem@afia.dev", "Internal Medicine", "sky"),
    ("Dr. Leen Mansour", "leen@afia.dev", "Pediatrics", "violet"),
    ("Dr. Fadi Odeh", "fadi@afia.dev", "Cardiology", "rose"),
]
SERVICES = [
    ("CONS", "General consultation", 25, 20, "teal"),
    ("FUP", "Follow-up visit", 15, 15, "sky"),
    ("PED", "Pediatric check-up", 25, 20, "violet"),
    ("CARD", "Cardiology consultation", 45, 30, "rose"),
    ("ECG", "ECG", 20, 15, "amber"),
    ("LAB", "Lab panel", 30, 15, "emerald"),
    ("VAC", "Vaccination", 10, 15, "indigo"),
]
FIRST_F = [
    "Lina",
    "Maya",
    "Rania",
    "Huda",
    "Noor",
    "Salma",
    "Dana",
    "Reem",
    "Aya",
    "Jana",
    "Layla",
    "Mona",
    "Sara",
    "Yara",
    "Hala",
    "Farah",
    "Tala",
    "Rawan",
    "Nour",
    "Amal",
]
FIRST_M = [
    "Omar",
    "Khaled",
    "Yousef",
    "Ahmad",
    "Tariq",
    "Sami",
    "Faris",
    "Ziad",
    "Basel",
    "Hassan",
    "Adam",
    "Rami",
    "Kareem",
    "Majd",
    "Laith",
    "Zaid",
    "Hamza",
    "Odai",
    "Nabil",
    "Saif",
]
LAST = [
    "Haddad",
    "Nasser",
    "Mansour",
    "Khoury",
    "Saleh",
    "Odeh",
    "Hamdan",
    "Jaber",
    "Darwish",
    "Barakat",
    "Amin",
    "Qasem",
    "Taha",
    "Najjar",
    "Issa",
    "Shami",
    "Abbas",
    "Fares",
    "Zoubi",
    "Masri",
    "Rifai",
    "Tamimi",
]
CONDITIONS = [
    ("Hypertension", ["lisinopril"]),
    ("Type 2 diabetes", ["metformin"]),
    ("Hyperlipidaemia", ["atorvastatin"]),
    ("Asthma", ["salbutamol"]),
    ("Hypothyroidism", ["levothyroxine"]),
    ("GERD", ["omeprazole"]),
    ("Atrial fibrillation", ["warfarin"]),
]
ALLERGIES = ["Penicillin", "Sulfa", "NSAIDs", "Latex", "Peanuts"]

# (reason, subjective, objective, assessment, plan, diagnoses, prescriptions, vitals tweak, specialty)
CASES = [
    (
        "Sore throat and fever",
        "Sore throat, fever and fatigue for 3 days. No cough. Eating less.",
        "Erythematous pharynx with tonsillar exudate, tender anterior cervical nodes.",
        "Acute pharyngitis, likely bacterial (Centor 4).",
        "Start antibiotics, fluids, paracetamol for fever.",
        [("J02.9", "Acute pharyngitis")],
        [("amoxicillin", "500 mg", "3 times daily", 10), ("paracetamol", "1 g", "as needed", 5)],
        {"temperature": 38.6, "heart_rate": 98},
        None,
    ),
    (
        "Blood pressure review",
        "Here for BP review. Occasional morning headaches. Adherent to medication.",
        "Heart sounds normal, no oedema. Fundi not examined.",
        "Essential hypertension, not at target.",
        "Increase lisinopril dose, home BP diary, reduce salt, recheck in 4 weeks.",
        [("I10", "Essential hypertension")],
        [("lisinopril", "20 mg", "once daily", 90)],
        {"bp_systolic": 148, "bp_diastolic": 94},
        None,
    ),
    (
        "Diabetes follow-up",
        "Routine diabetes follow-up. Increased thirst lately. Diet inconsistent.",
        "Feet: intact sensation, no ulcers. BMI elevated.",
        "Type 2 diabetes, suboptimal control.",
        "Continue metformin, dietitian referral, HbA1c and lipid profile today.",
        [("E11.9", "Type 2 diabetes mellitus")],
        [("metformin", "1000 mg", "twice daily", 90)],
        {"glucose": 212, "weight": 94, "height": 172},
        None,
    ),
    (
        "Cough and wheeze",
        "Wheezing and night cough for a week, worse with cold air. Uses inhaler more often.",
        "Expiratory wheeze bilaterally, no crackles.",
        "Asthma exacerbation, mild.",
        "Short course of oral steroid, review inhaler technique, action plan.",
        [("J45.909", "Asthma, uncomplicated")],
        [("salbutamol", "2 puffs", "every 4–6 hours as needed", 14), ("prednisolone", "40 mg", "once daily", 5)],
        {"spo2": 95, "respiratory_rate": 20},
        None,
    ),
    (
        "Burning urination",
        "Dysuria and urinary frequency for 2 days. No fever or flank pain.",
        "Mild suprapubic tenderness. Urine dipstick: leukocytes and nitrites positive.",
        "Uncomplicated urinary tract infection.",
        "Antibiotic course, fluids, return if fever or flank pain.",
        [("N39.0", "Urinary tract infection")],
        [("ciprofloxacin", "250 mg", "twice daily", 3)],
        {},
        None,
    ),
    (
        "Low back pain",
        "Low back pain after lifting boxes 5 days ago. No leg weakness or numbness.",
        "Paraspinal tenderness, straight-leg raise negative, normal neuro exam.",
        "Mechanical low back pain.",
        "Stay active, heat, short course of NSAID, physiotherapy if not improved in 2 weeks.",
        [("M54.5", "Low back pain")],
        [("ibuprofen", "400 mg", "3 times daily with food", 5)],
        {},
        None,
    ),
    (
        "Chest discomfort on exertion",
        "Chest tightness when climbing stairs for 1 month, settles with rest.",
        "Normal heart sounds. ECG: sinus rhythm, no acute changes.",
        "Suspected stable angina; hypertension.",
        "Start aspirin and statin, exercise stress test, return immediately if pain at rest.",
        [("I10", "Essential hypertension")],
        [("aspirin", "81 mg", "once daily", 90), ("atorvastatin", "40 mg", "at night", 90)],
        {"bp_systolic": 138, "bp_diastolic": 86, "heart_rate": 82},
        "Cardiology",
    ),
    (
        "Child with fever",
        "Fever and runny nose for 2 days, playing normally, drinking well.",
        "Clear chest, normal ears, mild nasal congestion.",
        "Viral upper respiratory infection.",
        "Fluids, paracetamol by weight, return if breathing difficulty or fever beyond 3 days.",
        [("J06.9", "Acute upper respiratory infection")],
        [("paracetamol", "15 mg/kg", "every 6 hours as needed", 3)],
        {"temperature": 38.2, "heart_rate": 110},
        "Pediatrics",
    ),
    (
        "Heartburn",
        "Burning epigastric pain after meals and at night for 3 weeks.",
        "Mild epigastric tenderness, no red flags.",
        "Gastro-oesophageal reflux disease.",
        "PPI for 8 weeks, avoid late meals, raise head of bed.",
        [("K21.9", "Gastro-oesophageal reflux disease")],
        [("omeprazole", "20 mg", "once daily before breakfast", 56)],
        {},
        None,
    ),
    (
        "Migraine headaches",
        "Recurrent one-sided throbbing headaches with light sensitivity, 3 per month.",
        "Normal neurological examination.",
        "Migraine without aura.",
        "Headache diary, triptan for attacks, avoid triggers.",
        [("G43.909", "Migraine, unspecified")],
        [("sumatriptan", "50 mg", "at onset, may repeat once", 30)],
        {},
        None,
    ),
]


def _vitals(rng: random.Random, age: int, tweak: dict) -> dict:
    v = {
        "bp_systolic": rng.randint(108, 128) + (age > 50) * rng.randint(0, 14),
        "bp_diastolic": rng.randint(68, 82),
        "heart_rate": rng.randint(62, 88),
        "temperature": round(rng.uniform(36.4, 37.1), 1),
        "spo2": rng.randint(96, 99),
        "respiratory_rate": rng.randint(12, 18),
        "weight": rng.randint(58, 92) if age >= 16 else rng.randint(12, 45),
        "height": rng.randint(155, 186) if age >= 16 else rng.randint(85, 160),
    }
    v.update(tweak)
    return v


def seed(db: Session, *, rng_seed: int = 7) -> bool:
    if db.scalar(select(User.id).limit(1)):
        return False
    rng = random.Random(rng_seed)
    real_now = clinic_now()
    today = real_now.date()
    # Anchor "today" inside opening hours so the demo always has a live queue, even when seeded at night.
    now = min(max(real_now, datetime.combine(today, time(9, 40))), datetime.combine(today, time(15, 50)))
    pw = hash_password(DEMO_PASSWORD)

    staff = [
        User(name="Clinic Admin", email="admin@afia.dev", password_hash=pw, role=Role.admin),
        User(name="Hiba Saleh", email="reception@afia.dev", password_hash=pw, role=Role.receptionist),
    ]
    doctors = [
        User(name=n, email=e, specialty=s, color=c, password_hash=pw, role=Role.doctor) for n, e, s, c in DOCTORS
    ]
    services = {code: Service(code=code, name=n, price=p, duration_min=d, color=c) for code, n, p, d, c in SERVICES}
    db.add_all([*staff, *doctors, *services.values()])
    db.flush()

    patients: list[Patient] = []
    for i in range(140):
        gender = "Female" if i % 2 else "Male"
        first = rng.choice(FIRST_F if gender == "Female" else FIRST_M)
        age = rng.choice([rng.randint(1, 15), rng.randint(18, 45), rng.randint(40, 82), rng.randint(25, 65)])
        dob = date(today.year - age, rng.randint(1, 12), rng.randint(1, 28))
        chronic = rng.sample(CONDITIONS, k=min(rng.choice([0, 0, 1, 1, 2]), 2)) if age > 30 else []
        p = Patient(
            mrn=f"AF-{i + 1:05d}",
            first_name=first,
            last_name=rng.choice(LAST),
            gender=gender,
            date_of_birth=dob,
            phone=f"+962 7{rng.choice([7, 8, 9])} {rng.randint(100, 999)} {rng.randint(1000, 9999)}",
            email=f"{first.lower()}.{i}@mail.example" if rng.random() < 0.6 else None,
            blood_type=rng.choice(["A+", "O+", "B+", "AB+", "A-", "O-"]),
            address=rng.choice(
                [
                    "Abdoun, Amman",
                    "Khalda, Amman",
                    "Jabal Amman",
                    "Shmeisani, Amman",
                    "Sweifieh, Amman",
                    "Irbid",
                    "Zarqa",
                ]
            ),
            emergency_contact=(
                f"{rng.choice(FIRST_F + FIRST_M)} {rng.choice(LAST)} · "
                f"+962 79 {rng.randint(100, 999)} {rng.randint(1000, 9999)}"
            ),
            allergies=rng.sample(ALLERGIES, k=1) if rng.random() < 0.18 else [],
            conditions=[c for c, _ in chronic],
            medications=[m for _, meds in chronic for m in meds],
            insurance=rng.choice([None, "NatHealth", "MedNet", "GlobeMed"]),
            created_at=datetime.combine(
                today - timedelta(days=rng.randint(0, 25) if rng.random() < 0.12 else rng.randint(40, 700)), time(10)
            ),
        )
        patients.append(p)
    db.add_all(patients)
    db.flush()

    invoice_no = 0
    spec_service = {"Pediatrics": "PED", "Cardiology": "CARD"}
    for offset in range(-45, 15):
        day = today + timedelta(days=offset)
        if day.weekday() == 4:
            continue
        for doctor in doctors:
            cursor = datetime.combine(day, time(8, 30))
            pool = [p for p in patients if (p.age(day) < 16) == (doctor.specialty == "Pediatrics")]
            # today is fully booked so the live queue always has activity
            visits_today = rng.randint(12, 15) if offset == 0 else rng.randint(5, 9)
            if offset > 0:
                visits_today = rng.randint(2, 7)
            for _ in range(visits_today):
                service = services[
                    spec_service.get(doctor.specialty, rng.choice(["CONS", "CONS", "FUP", "LAB", "ECG"]))
                ]
                cursor += timedelta(minutes=rng.choice([0, 15, 15, 30, 45]))
                end = cursor + timedelta(minutes=service.duration_min)
                if end.time() > time(17, 45):
                    break
                patient = rng.choice(pool)
                cases = [
                    c
                    for c in CASES
                    if c[8] in (None, doctor.specialty) and (c[8] == "Pediatrics") == (doctor.specialty == "Pediatrics")
                ]
                case = rng.choice(cases)
                appt = Appointment(
                    patient_id=patient.id,
                    doctor_id=doctor.id,
                    service_id=service.id,
                    starts_at=cursor,
                    ends_at=end,
                    reason=case[0],
                    created_at=cursor - timedelta(days=rng.randint(1, 10)),
                )
                if end <= now:
                    roll = rng.random()
                    appt.status = (
                        AppointmentStatus.no_show
                        if roll < 0.07
                        else AppointmentStatus.cancelled
                        if roll < 0.13
                        else AppointmentStatus.completed
                    )
                elif cursor <= now < end:
                    appt.status = AppointmentStatus.in_progress
                elif day == today and cursor - now < timedelta(minutes=50):
                    appt.status = AppointmentStatus.checked_in
                    # relative to the real clock so the live queue shows realistic waiting times
                    appt.checked_in_at = real_now - timedelta(minutes=rng.randint(3, 25))
                db.add(appt)
                db.flush()
                if appt.status in (AppointmentStatus.completed, AppointmentStatus.in_progress):
                    age = patient.age(day)
                    visit = Visit(
                        patient_id=patient.id,
                        doctor_id=doctor.id,
                        appointment_id=appt.id,
                        started_at=cursor,
                        chief_complaint=case[0],
                        subjective=case[1],
                        objective=case[2],
                        vitals=_vitals(rng, age, case[7]),
                    )
                    if appt.status == AppointmentStatus.completed:
                        visit.assessment, visit.plan = case[3], case[4]
                        visit.diagnoses = [{"code": c, "label": label} for c, label in case[5]]
                        visit.follow_up_days = rng.choice([7, 14, 28, None])
                        visit.signed_at = end
                        visit.prescriptions = [
                            Prescription(drug=d, dose=dose, frequency=f, duration_days=n)
                            for d, dose, f, n in case[6]
                            if not (d == "amoxicillin" and "Penicillin" in patient.allergies)
                        ]
                        invoice_no += 1
                        paid = offset < -3 or rng.random() < 0.6
                        overdue_bias = rng.random() < 0.08
                        db.add(
                            Invoice(
                                number=f"INV-{day:%Y}-{invoice_no:05d}",
                                patient_id=patient.id,
                                visit_id=None,
                                issued_at=end,
                                due_at=end + timedelta(days=14),
                                items=[{"description": service.name, "quantity": 1, "unit_price": service.price}],
                                discount=5.0 if patient.insurance and rng.random() < 0.3 else 0.0,
                                status=InvoiceStatus.unpaid if (overdue_bias or not paid) else InvoiceStatus.paid,
                                paid_at=None if (overdue_bias or not paid) else end + timedelta(minutes=10),
                                payment_method=None
                                if (overdue_bias or not paid)
                                else rng.choice(["cash", "card", "insurance"]),
                            )
                        )
                    db.add(visit)
                    db.flush()
                cursor = end

    # number invoices chronologically (they were created per doctor) and link them to their visits;
    # temporary numbers first so the unique constraint never sees a clash mid-update
    invoices = list(db.scalars(select(Invoice).order_by(Invoice.issued_at, Invoice.id)))
    for inv in invoices:
        inv.number = f"TMP-{inv.id}"
    db.flush()
    for n, inv in enumerate(invoices, start=1):
        inv.number = f"INV-{inv.issued_at:%Y}-{n:05d}"
    for inv in invoices:
        inv.visit_id = db.scalar(
            select(Visit.id)
            .join(Appointment)
            .where(Appointment.ends_at == inv.issued_at, Visit.patient_id == inv.patient_id)
        )
    labs = {
        "Type 2 diabetes": ("HbA1c", "%", 4.0, 5.6, (6.2, 9.4)),
        "Hyperlipidaemia": ("LDL cholesterol", "mg/dL", None, 130, (95, 190)),
        "Hypothyroidism": ("TSH", "mIU/L", 0.4, 4.0, (1.2, 7.8)),
        "Hypertension": ("Creatinine", "mg/dL", 0.6, 1.2, (0.7, 1.5)),
    }
    for p in patients:
        for cond in p.conditions:
            if cond in labs:
                test, unit, low, high, (lo, hi) = labs[cond]
                for months in (5, 2, 0):
                    db.add(
                        LabResult(
                            patient_id=p.id,
                            test=test,
                            unit=unit,
                            low=low,
                            high=high,
                            value=round(rng.uniform(lo, hi), 1),
                            taken_at=now - timedelta(days=30 * months + rng.randint(1, 20)),
                        )
                    )
        if rng.random() < 0.3:
            db.add(
                LabResult(
                    patient_id=p.id,
                    test="Haemoglobin",
                    unit="g/dL",
                    low=12.0,
                    high=17.0,
                    value=round(rng.uniform(10.5, 15.5), 1),
                    taken_at=now - timedelta(days=rng.randint(5, 90)),
                )
            )
    db.commit()
    return True
