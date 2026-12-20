from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from .models import AppointmentStatus, Role


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(ORM):
    id: int
    name: str
    email: str
    role: Role
    specialty: str | None = None
    color: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ServiceOut(ORM):
    id: int
    code: str
    name: str
    price: float
    duration_min: int
    color: str


# ── Patients ──────────────────────────────────────────────────────────
class PatientIn(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(min_length=1, max_length=80)
    gender: Literal["Female", "Male"]
    date_of_birth: date
    phone: str = Field(min_length=6, max_length=40)
    email: EmailStr | None = None
    blood_type: Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] | None = None
    address: str | None = None
    emergency_contact: str | None = None
    allergies: list[str] = []
    conditions: list[str] = []
    medications: list[str] = []
    insurance: str | None = None

    @field_validator("date_of_birth")
    @classmethod
    def not_in_future(cls, value: date) -> date:
        if value > date.today():
            raise ValueError("Date of birth cannot be in the future")
        return value


class PatientUpdate(BaseModel):
    phone: str | None = None
    email: EmailStr | None = None
    address: str | None = None
    emergency_contact: str | None = None
    allergies: list[str] | None = None
    conditions: list[str] | None = None
    medications: list[str] | None = None
    insurance: str | None = None


class PatientRow(BaseModel):
    id: int
    mrn: str
    name: str
    gender: str
    age: int
    phone: str
    last_visit: datetime | None
    next_appointment: datetime | None
    conditions: list[str]
    allergies: list[str]
    status: Literal["active", "new", "inactive"]


class PatientPage(BaseModel):
    items: list[PatientRow]
    total: int
    page: int
    size: int


# ── Appointments ──────────────────────────────────────────────────────
class AppointmentIn(BaseModel):
    patient_id: int
    doctor_id: int
    service_id: int
    starts_at: datetime
    reason: str = Field(default="", max_length=255)


class AppointmentUpdate(BaseModel):
    starts_at: datetime | None = None
    doctor_id: int | None = None
    reason: str | None = None


class StatusIn(BaseModel):
    status: AppointmentStatus


class AppointmentOut(BaseModel):
    id: int
    patient_id: int
    patient_name: str
    patient_mrn: str
    doctor_id: int
    doctor_name: str
    doctor_color: str
    service: str
    service_color: str
    starts_at: datetime
    ends_at: datetime
    status: AppointmentStatus
    reason: str
    visit_id: int | None = None


# ── Visits ────────────────────────────────────────────────────────────
class Vitals(BaseModel):
    bp_systolic: float | None = Field(default=None, ge=40, le=300)
    bp_diastolic: float | None = Field(default=None, ge=20, le=200)
    heart_rate: float | None = Field(default=None, ge=20, le=250)
    temperature: float | None = Field(default=None, ge=30, le=45)
    spo2: float | None = Field(default=None, ge=50, le=100)
    respiratory_rate: float | None = Field(default=None, ge=4, le=60)
    weight: float | None = Field(default=None, ge=1, le=400)
    height: float | None = Field(default=None, ge=40, le=250)
    glucose: float | None = Field(default=None, ge=20, le=800)


class PrescriptionIn(BaseModel):
    drug: str = Field(min_length=2, max_length=120)
    dose: str = Field(min_length=1, max_length=60)
    frequency: str = Field(min_length=1, max_length=60)
    duration_days: int = Field(default=7, ge=1, le=365)
    instructions: str = ""


class PrescriptionOut(PrescriptionIn, ORM):
    id: int


class Diagnosis(BaseModel):
    code: str
    label: str


class VisitUpdate(BaseModel):
    chief_complaint: str | None = None
    subjective: str | None = None
    objective: str | None = None
    assessment: str | None = None
    plan: str | None = None
    vitals: Vitals | None = None
    diagnoses: list[Diagnosis] | None = None
    prescriptions: list[PrescriptionIn] | None = None
    follow_up_days: int | None = Field(default=None, ge=1, le=365)


class VisitOut(BaseModel):
    id: int
    patient_id: int
    patient_name: str
    doctor_name: str
    appointment_id: int | None
    started_at: datetime
    chief_complaint: str
    subjective: str
    objective: str
    assessment: str
    plan: str
    vitals: dict
    diagnoses: list[Diagnosis]
    prescriptions: list[PrescriptionOut]
    follow_up_days: int | None
    signed_at: datetime | None
    invoice_id: int | None = None


class LabOut(BaseModel):
    id: int
    test: str
    value: float
    unit: str
    low: float | None
    high: float | None
    flag: str
    taken_at: datetime


class PatientProfile(BaseModel):
    id: int
    mrn: str
    first_name: str
    last_name: str
    name: str
    gender: str
    age: int
    date_of_birth: date
    phone: str
    email: str | None
    blood_type: str | None
    address: str | None
    emergency_contact: str | None
    insurance: str | None
    allergies: list[str]
    conditions: list[str]
    medications: list[str]
    latest_vitals: dict
    vitals_history: list[dict]
    visits: list[VisitOut]
    labs: list[LabOut]
    upcoming: list[AppointmentOut]
    invoices: list["InvoiceOut"]
    balance_due: float


# ── Billing ───────────────────────────────────────────────────────────
class InvoiceItem(BaseModel):
    description: str
    quantity: int = Field(ge=1)
    unit_price: float = Field(ge=0)


class InvoiceOut(BaseModel):
    id: int
    number: str
    patient_id: int
    patient_name: str
    issued_at: datetime
    due_at: datetime
    items: list[InvoiceItem]
    subtotal: float
    discount: float
    tax_rate: float
    total: float
    status: Literal["paid", "unpaid", "overdue", "void"]
    paid_at: datetime | None
    payment_method: str | None


class PaymentIn(BaseModel):
    method: Literal["cash", "card", "insurance", "transfer"]


class AssistIn(BaseModel):
    visit_id: int
