export type Role = "admin" | "doctor" | "receptionist";
export type AppointmentStatus = "scheduled" | "checked_in" | "in_progress" | "completed" | "cancelled" | "no_show";
export type InvoiceStatus = "paid" | "unpaid" | "overdue" | "void";

export interface User { id: number; name: string; email: string; role: Role; specialty: string | null; color: string }
export interface Service { id: number; code: string; name: string; price: number; duration_min: number; color: string }

export interface PatientRow {
  id: number; mrn: string; name: string; gender: string; age: number; phone: string; last_visit: string | null;
  next_appointment: string | null; conditions: string[]; allergies: string[]; status: "active" | "new" | "inactive";
}
export interface PatientPage { items: PatientRow[]; total: number; page: number; size: number }

export interface Appointment {
  id: number; patient_id: number; patient_name: string; patient_mrn: string; doctor_id: number; doctor_name: string;
  doctor_color: string; service: string; service_color: string; starts_at: string; ends_at: string;
  status: AppointmentStatus; reason: string; visit_id: number | null; waiting_min?: number;
}

export interface Vitals {
  bp_systolic?: number | null; bp_diastolic?: number | null; heart_rate?: number | null; temperature?: number | null;
  spo2?: number | null; respiratory_rate?: number | null; weight?: number | null; height?: number | null; glucose?: number | null;
}
export interface Diagnosis { code: string; label: string }
export interface Prescription { id?: number; drug: string; dose: string; frequency: string; duration_days: number; instructions: string }
export interface Visit {
  id: number; patient_id: number; patient_name: string; doctor_name: string; appointment_id: number | null; started_at: string;
  chief_complaint: string; subjective: string; objective: string; assessment: string; plan: string; vitals: Vitals;
  diagnoses: Diagnosis[]; prescriptions: Prescription[]; follow_up_days: number | null; signed_at: string | null; invoice_id: number | null;
}
export interface Lab { id: number; test: string; value: number; unit: string; low: number | null; high: number | null; flag: string; taken_at: string }
export interface InvoiceItem { description: string; quantity: number; unit_price: number }
export interface Invoice {
  id: number; number: string; patient_id: number; patient_name: string; issued_at: string; due_at: string; items: InvoiceItem[];
  subtotal: number; discount: number; tax_rate: number; total: number; status: InvoiceStatus; paid_at: string | null; payment_method: string | null;
}
export interface PatientProfile {
  id: number; mrn: string; first_name: string; last_name: string; name: string; gender: string; age: number; date_of_birth: string;
  phone: string; email: string | null; blood_type: string | null; address: string | null; emergency_contact: string | null;
  insurance: string | null; allergies: string[]; conditions: string[]; medications: string[];
  latest_vitals: Vitals & { date?: string }; vitals_history: (Vitals & { date: string })[]; visits: Visit[]; labs: Lab[];
  upcoming: Appointment[]; invoices: Invoice[]; balance_due: number;
}

export interface Interaction { severity: "major" | "moderate" | "allergy"; drugs: string[]; message: string }
export interface AssistResult {
  clinician_summary: string; patient_summary: string; follow_ups: string[]; vital_flags: { key: string; level: string; message: string }[];
  derived_vitals: Record<string, string | number>; interactions: Interaction[]; icd_suggestions: Diagnosis[]; engine: string; disclaimer: string;
}

export interface Dashboard {
  clinic: string; currency: string;
  kpis: { appointments_today: number; completed_today: number; patients_total: number; new_patients_month: number; revenue_month: number;
    revenue_change: number | null; no_show_rate: number; outstanding: number };
  appointments_per_day: { date: string; count: number }[];
  revenue_by_service: { service: string; revenue: number }[];
  queue: Appointment[]; today: Appointment[];
  doctors: { id: number; name: string; specialty: string | null; color: string; status: "with_patient" | "available"; utilization: number; appointments_today: number; next: string | null }[];
}
export interface InvoiceList { summary: { paid: number; outstanding: number; overdue: number; count: number }; items: Invoice[] }
