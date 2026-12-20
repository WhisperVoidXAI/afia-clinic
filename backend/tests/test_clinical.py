from app.clinical.assistant import assist_visit
from app.clinical.icd import suggest_icd
from app.clinical.medications import check_interactions
from app.clinical.vitals import assess_vitals, bmi, bp_category


def test_blood_pressure_categories():
    assert bp_category(115, 75) == "Normal"
    assert bp_category(125, 75) == "Elevated"
    assert bp_category(132, 78) == "Hypertension stage 1"
    assert bp_category(150, 85) == "Hypertension stage 2"
    assert bp_category(190, 100) == "Hypertensive crisis"


def test_vitals_flags_and_derived_values():
    derived, flags = assess_vitals(
        {
            "bp_systolic": 185,
            "bp_diastolic": 95,
            "heart_rate": 105,
            "temperature": 38.4,
            "spo2": 89,
            "weight": 95,
            "height": 170,
        }
    )
    levels = {f.key: f.level for f in flags}
    assert levels == {
        "bp": "critical",
        "heart_rate": "warning",
        "temperature": "warning",
        "spo2": "critical",
        "bmi": "info",
    }
    assert derived["bmi"] == bmi(95, 170) == 32.9 and derived["bmi_category"] == "Obesity"
    assert assess_vitals({"bp_systolic": 118, "bp_diastolic": 76, "heart_rate": 70})[1] == []


def test_drug_interactions_and_allergies():
    found = check_interactions(["Warfarin", "ibuprofen", "amoxicillin"], ["Penicillin"])
    assert [f.severity for f in found] == ["allergy", "major"]
    assert found[1].drugs == ("warfarin", "ibuprofen")
    assert check_interactions(["simvastatin", "clarithromycin"])[0].severity == "major"
    assert check_interactions(["cephalexin"], ["Penicillin"])[0].severity == "moderate"
    assert check_interactions(["paracetamol", "omeprazole"]) == []


def test_icd_suggestions_rank_specific_matches():
    codes = [s["code"] for s in suggest_icd("Known type 2 diabetes with high blood pressure and heartburn")]
    assert {"E11.9", "I10", "K21.9"} <= set(codes)
    assert suggest_icd("nothing relevant here") == []


def test_assistant_flags_prescription_risks_and_follow_ups():
    out = assist_visit(
        patient={
            "age": 67,
            "gender": "Male",
            "allergies": ["Penicillin"],
            "conditions": ["Atrial fibrillation"],
            "medications": ["warfarin"],
        },
        visit={
            "chief_complaint": "Sore throat",
            "subjective": "Sore throat for 3 days",
            "objective": "Exudate",
            "assessment": "Pharyngitis",
            "plan": "Antibiotics",
            "vitals": {"bp_systolic": 150, "bp_diastolic": 92},
            "diagnoses": [{"code": "J02.9", "label": "Acute pharyngitis"}],
        },
        prescriptions=[
            {"drug": "amoxicillin", "dose": "500 mg", "frequency": "tid", "duration_days": 10},
            {"drug": "ibuprofen", "dose": "400 mg", "frequency": "tid", "duration_days": 5},
        ],
        labs=[],
    )
    assert out.engine == "local" and out.disclaimer
    assert [i.severity for i in out.interactions][:2] == ["allergy", "major"]
    assert any("blood pressure" in f.lower() for f in out.follow_ups)
    assert any(f.startswith("Review prescription: amoxicillin") for f in out.follow_ups)
    assert out.clinician_summary.startswith("67-year-old male presenting with sore throat")
