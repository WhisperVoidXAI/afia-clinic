"""Curated, intentionally small knowledge base of high-signal drug–drug and drug–allergy interactions.

A production system should use a maintained drug database (e.g. RxNorm/DrugBank); this table covers
common primary-care combinations so the safety checks are demonstrable and testable.
"""

from dataclasses import dataclass

# drug -> class labels used by the interaction rules
DRUG_CLASSES: dict[str, set[str]] = {
    "warfarin": {"anticoagulant"},
    "apixaban": {"anticoagulant"},
    "aspirin": {"nsaid", "antiplatelet"},
    "ibuprofen": {"nsaid"},
    "naproxen": {"nsaid"},
    "diclofenac": {"nsaid"},
    "clopidogrel": {"antiplatelet"},
    "lisinopril": {"ace_inhibitor"},
    "enalapril": {"ace_inhibitor"},
    "losartan": {"arb"},
    "spironolactone": {"potassium_sparing"},
    "potassium chloride": {"potassium"},
    "metformin": {"biguanide"},
    "simvastatin": {"statin_cyp3a4"},
    "atorvastatin": {"statin_cyp3a4"},
    "clarithromycin": {"macrolide", "cyp3a4_inhibitor"},
    "erythromycin": {"macrolide", "cyp3a4_inhibitor"},
    "fluconazole": {"cyp3a4_inhibitor"},
    "sertraline": {"ssri"},
    "fluoxetine": {"ssri"},
    "citalopram": {"ssri", "qt_prolonging"},
    "tramadol": {"serotonergic_opioid"},
    "sumatriptan": {"triptan"},
    "amoxicillin": {"penicillin"},
    "amoxicillin-clavulanate": {"penicillin"},
    "penicillin v": {"penicillin"},
    "cephalexin": {"cephalosporin"},
    "azithromycin": {"macrolide", "qt_prolonging"},
    "ciprofloxacin": {"fluoroquinolone", "qt_prolonging"},
    "levothyroxine": {"thyroid"},
    "omeprazole": {"ppi"},
    "paracetamol": {"analgesic"},
    "salbutamol": {"beta_agonist"},
    "amlodipine": {"ccb"},
    "insulin glargine": {"insulin"},
    "prednisolone": {"corticosteroid"},
}

# (class A, class B, severity, message)
RULES: list[tuple[str, str, str, str]] = [
    ("anticoagulant", "nsaid", "major", "Bleeding risk is significantly increased"),
    ("anticoagulant", "antiplatelet", "major", "Additive bleeding risk"),
    ("ace_inhibitor", "potassium_sparing", "major", "Risk of hyperkalaemia — monitor potassium"),
    ("ace_inhibitor", "potassium", "major", "Risk of hyperkalaemia — monitor potassium"),
    ("arb", "potassium_sparing", "major", "Risk of hyperkalaemia — monitor potassium"),
    ("ace_inhibitor", "arb", "major", "Dual RAS blockade increases kidney injury and hyperkalaemia risk"),
    ("ace_inhibitor", "nsaid", "moderate", "NSAIDs reduce the antihypertensive effect and may harm kidney function"),
    ("statin_cyp3a4", "cyp3a4_inhibitor", "major", "Raised statin levels — risk of myopathy/rhabdomyolysis"),
    ("ssri", "serotonergic_opioid", "major", "Risk of serotonin syndrome"),
    ("ssri", "triptan", "moderate", "Possible serotonin syndrome — counsel the patient"),
    ("ssri", "nsaid", "moderate", "Increased gastrointestinal bleeding risk"),
    ("qt_prolonging", "qt_prolonging", "major", "Additive QT prolongation"),
    ("corticosteroid", "nsaid", "moderate", "Increased risk of GI ulceration"),
    ("anticoagulant", "macrolide", "moderate", "May increase INR — monitor closely"),
]

ALLERGY_CLASSES = {
    "penicillin": {"penicillin"},
    "sulfa": {"sulfonamide"},
    "nsaids": {"nsaid"},
    "aspirin": {"nsaid", "antiplatelet"},
    "cephalosporins": {"cephalosporin"},
    "macrolides": {"macrolide"},
}


@dataclass(frozen=True)
class Interaction:
    severity: str  # major | moderate | allergy
    drugs: tuple[str, ...]
    message: str


def classes_of(drug: str) -> set[str]:
    return DRUG_CLASSES.get(drug.strip().lower(), set())


def check_interactions(drugs: list[str], allergies: list[str] | None = None) -> list[Interaction]:
    found: list[Interaction] = []
    names = [d.strip().lower() for d in drugs if d.strip()]
    for i, a in enumerate(names):
        for b in names[i + 1 :]:
            ca, cb = classes_of(a), classes_of(b)
            for x, y, severity, message in RULES:
                if (x in ca and y in cb) or (y in ca and x in cb):
                    found.append(Interaction(severity, (a, b), message))
                    break
    for allergy in allergies or []:
        allergy_classes = ALLERGY_CLASSES.get(allergy.strip().lower(), {allergy.strip().lower()})
        for drug in names:
            overlap = classes_of(drug) & allergy_classes or ({drug} & allergy_classes)
            if overlap:
                found.append(Interaction("allergy", (drug,), f"Patient is allergic to {allergy}"))
            elif "penicillin" in allergy_classes and "cephalosporin" in classes_of(drug):
                found.append(Interaction("moderate", (drug,), "Possible cross-reactivity with penicillin allergy"))
    order = {"allergy": 0, "major": 1, "moderate": 2}
    return sorted(found, key=lambda f: order[f.severity])
