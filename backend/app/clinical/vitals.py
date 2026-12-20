"""Interpret vital signs against widely used adult reference ranges (ACC/AHA 2017 for blood pressure)."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Flag:
    key: str
    level: str  # info | warning | critical
    message: str


def bp_category(systolic: float, diastolic: float) -> str:
    if systolic > 180 or diastolic > 120:
        return "Hypertensive crisis"
    if systolic >= 140 or diastolic >= 90:
        return "Hypertension stage 2"
    if systolic >= 130 or diastolic >= 80:
        return "Hypertension stage 1"
    if systolic >= 120:
        return "Elevated"
    return "Normal"


def bmi(weight_kg: float, height_cm: float) -> float:
    return round(weight_kg / (height_cm / 100) ** 2, 1)


def bmi_category(value: float) -> str:
    if value < 18.5:
        return "Underweight"
    if value < 25:
        return "Healthy weight"
    if value < 30:
        return "Overweight"
    return "Obesity"


def assess_vitals(v: dict) -> tuple[dict, list[Flag]]:
    """Return derived values (BMI, BP category) and flags for abnormal readings."""
    derived: dict = {}
    flags: list[Flag] = []
    sys_, dia = v.get("bp_systolic"), v.get("bp_diastolic")
    if sys_ and dia:
        category = bp_category(sys_, dia)
        derived["bp_category"] = category
        if category == "Hypertensive crisis":
            flags.append(Flag("bp", "critical", f"BP {sys_:.0f}/{dia:.0f} — hypertensive crisis range"))
        elif category.startswith("Hypertension"):
            flags.append(Flag("bp", "warning", f"BP {sys_:.0f}/{dia:.0f} — {category.lower()}"))
        elif sys_ < 90 or dia < 60:
            flags.append(Flag("bp", "warning", f"BP {sys_:.0f}/{dia:.0f} — low blood pressure"))
    if (hr := v.get("heart_rate")) is not None:
        if hr > 120 or hr < 45:
            flags.append(Flag("heart_rate", "critical", f"Heart rate {hr:.0f} bpm"))
        elif hr > 100:
            flags.append(Flag("heart_rate", "warning", f"Tachycardia ({hr:.0f} bpm)"))
        elif hr < 55:
            flags.append(Flag("heart_rate", "info", f"Bradycardia ({hr:.0f} bpm)"))
    if (t := v.get("temperature")) is not None:
        if t >= 39.5:
            flags.append(Flag("temperature", "critical", f"High fever ({t:.1f} °C)"))
        elif t >= 38.0:
            flags.append(Flag("temperature", "warning", f"Fever ({t:.1f} °C)"))
        elif t < 35.5:
            flags.append(Flag("temperature", "warning", f"Low temperature ({t:.1f} °C)"))
    if (spo2 := v.get("spo2")) is not None:
        if spo2 < 90:
            flags.append(Flag("spo2", "critical", f"SpO₂ {spo2:.0f}% — hypoxaemia"))
        elif spo2 < 94:
            flags.append(Flag("spo2", "warning", f"SpO₂ {spo2:.0f}% — below normal"))
    if (rr := v.get("respiratory_rate")) is not None and (rr > 24 or rr < 10):
        flags.append(Flag("respiratory_rate", "warning", f"Respiratory rate {rr:.0f}/min"))
    if v.get("weight") and v.get("height"):
        value = bmi(v["weight"], v["height"])
        derived["bmi"], derived["bmi_category"] = value, bmi_category(value)
        if value >= 30 or value < 18.5:
            flags.append(Flag("bmi", "info", f"BMI {value} — {bmi_category(value).lower()}"))
    if (glucose := v.get("glucose")) is not None:
        if glucose >= 200:
            flags.append(Flag("glucose", "warning", f"Random glucose {glucose:.0f} mg/dL"))
        elif glucose < 70:
            flags.append(Flag("glucose", "critical", f"Hypoglycaemia ({glucose:.0f} mg/dL)"))
    return derived, flags
