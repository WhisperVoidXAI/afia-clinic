"""Keyword-based ICD-10 suggestions for common primary-care presentations."""

import re

ICD10: list[tuple[str, str, tuple[str, ...]]] = [
    ("I10", "Essential (primary) hypertension", ("hypertension", "high blood pressure", "elevated bp")),
    ("E11.9", "Type 2 diabetes mellitus without complications", ("type 2 diabetes", "diabetes", "t2dm", "hba1c")),
    ("E78.5", "Hyperlipidaemia, unspecified", ("hyperlipidemia", "hyperlipidaemia", "high cholesterol", "ldl")),
    (
        "J06.9",
        "Acute upper respiratory infection",
        ("upper respiratory", "uri", "common cold", "sore throat", "runny nose", "coryza"),
    ),
    ("J02.9", "Acute pharyngitis", ("pharyngitis", "sore throat", "tonsil")),
    ("J45.909", "Asthma, uncomplicated", ("asthma", "wheeze", "wheezing")),
    ("J18.9", "Pneumonia, unspecified organism", ("pneumonia", "consolidation", "crackles")),
    ("N39.0", "Urinary tract infection", ("uti", "urinary tract infection", "dysuria", "burning urination")),
    ("K21.9", "Gastro-oesophageal reflux disease", ("gerd", "reflux", "heartburn")),
    ("K29.70", "Gastritis, unspecified", ("gastritis", "epigastric pain")),
    ("M54.5", "Low back pain", ("low back pain", "lumbar pain", "back pain")),
    ("R51", "Headache", ("headache", "head ache")),
    ("G43.909", "Migraine, unspecified", ("migraine", "aura", "photophobia")),
    ("F41.1", "Generalised anxiety disorder", ("anxiety", "anxious", "panic")),
    ("F32.9", "Major depressive disorder, single episode", ("depression", "low mood", "depressed")),
    ("E03.9", "Hypothyroidism, unspecified", ("hypothyroidism", "tsh high", "fatigue and weight gain")),
    ("D50.9", "Iron deficiency anaemia", ("iron deficiency", "anemia", "anaemia", "low ferritin")),
    ("R50.9", "Fever, unspecified", ("fever", "pyrexia", "febrile")),
    ("L30.9", "Dermatitis, unspecified", ("dermatitis", "eczema", "rash", "itchy skin")),
    ("E66.9", "Obesity, unspecified", ("obesity", "obese", "bmi 3")),
]


def suggest_icd(text: str, limit: int = 4) -> list[dict]:
    lowered = text.lower()
    scored = []
    for code, label, terms in ICD10:
        hits = [t for t in terms if re.search(rf"(?<![a-z]){re.escape(t)}", lowered)]
        if hits:
            scored.append(
                (len(hits) + max(len(t) for t in hits) / 100, {"code": code, "label": label, "matched": hits})
            )
    return [item for _, item in sorted(scored, key=lambda s: s[0], reverse=True)[:limit]]
