<div align="center">

<img src="frontend/public/favicon.svg" width="72" alt="Afia Clinic logo" />

# Afia Clinic · عيادة عافية

**A clinic management system with smart scheduling, electronic medical records, billing and an AI clinical assistant that checks every prescription, in English and Arabic.**

[![CI](https://github.com/WhisperVoidXAI/afia-clinic/actions/workflows/ci.yml/badge.svg)](https://github.com/WhisperVoidXAI/afia-clinic/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.11%20%7C%203.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)

[English](#overview) · [العربية](#نظرة-عامة)

<img src="docs/screenshots/overview.jpg" alt="Afia Clinic overview dashboard" width="900" />

</div>

---

## Overview

Afia Clinic runs the day of a multi-doctor outpatient clinic: reception books appointments and checks patients in, doctors write SOAP visit notes with an AI assistant at their side, and the front desk collects payments. Every access to a medical record is written to an audit log.

| | |
|---|---|
| 🗓️ **Smart scheduling** | Weekly calendar per doctor or for the whole clinic, live availability on a 15-minute grid, opening hours and the weekly closing day enforced, double bookings rejected, and a status workflow from *scheduled* to *checked in*, *in progress* and *completed*. |
| 🩺 **Electronic medical records** | Patient profiles with allergies, chronic conditions, medications, vitals history and trend charts, lab results, visits and invoices. |
| 🤖 **AI clinical assistant** | Flags abnormal vital signs (ACC/AHA 2017 blood-pressure categories), checks drug–drug and drug–allergy interactions **live while the doctor types**, suggests ICD-10 codes, and writes a clinician summary and a plain-language patient summary. |
| 💳 **Billing** | An invoice is issued automatically when a visit is signed; payments by cash, card, insurance or transfer; overdue tracking and voiding. |

The assistant works **offline by default** with a deterministic engine. Set `OPENAI_API_KEY` to have an OpenAI-compatible model write the narrative summaries as well; the safety checks always run locally.

> ⚠️ This is a portfolio project. Its interaction table is intentionally small and it is not a medical device: do not use it for real clinical decisions.

## Screenshots

| Visit note with the AI assistant | Patient record (Arabic, dark mode) |
|---|---|
| <img src="docs/screenshots/visit-ai-assistant.jpg" alt="Visit note with AI assistant" /> | <img src="docs/screenshots/patient-profile-arabic-dark.jpg" alt="Patient profile in Arabic and dark mode" /> |
| **Weekly calendar** | **Billing** |
| <img src="docs/screenshots/calendar.jpg" alt="Weekly calendar" /> | <img src="docs/screenshots/billing.jpg" alt="Billing" /> |
| **Overview dashboard** | **Sign-in** |
| <img src="docs/screenshots/overview.jpg" alt="Overview dashboard" /> | <img src="docs/screenshots/login.jpg" alt="Sign-in page" /> |

## Features

**Front desk**
- Patient registry with search by name, MRN or phone, filters, sorting, pagination and duplicate detection
- Booking drawer with patient search, doctor, service, date and free time slots
- Check-in and a live waiting-room queue with waiting times

**Doctors**
- SOAP visit notes: vitals, subjective, objective, assessment, plan
- ICD-10 search and suggestions, prescriptions with dose, frequency and duration
- Live interaction and allergy warnings, AI summaries, then **sign and lock** the note

**Management**
- Overview: appointments today, revenue against last month, no-show rate, outstanding balance, 14-day trend, revenue by service, doctors' load
- Billing dashboard with paid, outstanding and overdue totals
- **Audit log** of who viewed or changed which record (admins only)

**Platform**
- Full **Arabic / English** interface with right-to-left layout, plus **dark mode**
- Roles: admin, doctor and receptionist, with permissions enforced in the API
- 140 seeded patients, four doctors and two months of realistic appointments, visits, labs and invoices

## Architecture

```mermaid
flowchart LR
    subgraph Web["Next.js 15 · React 19 · Tailwind 4"]
        UI[Overview · Calendar · Patients · Visits · Billing · Audit]
    end
    subgraph API["FastAPI"]
        R[Routers] --> SCH[Scheduling rules]
        R --> DB[(SQLAlchemy 2 · SQLite / any SQL database)]
        R --> AUD[Audit log]
        R --> CA[Clinical assistant]
        CA --> V[Vital-sign rules]
        CA --> I[Interaction & allergy rules]
        CA --> ICD[ICD-10 suggestions]
        CA --> P{Provider}
        P -->|no key| T[Template summaries]
        P -->|OPENAI_API_KEY| LLM[OpenAI-compatible LLM]
    end
    UI -- "REST + JWT" --> R
```

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, Recharts, lucide-react |
| Backend | FastAPI, SQLAlchemy 2, Pydantic 2, PyJWT, httpx |
| Clinical logic | Rule-based vitals interpretation, interaction and allergy checks, ICD-10 matching, optional LLM summaries |
| Quality | pytest (16 tests covering the full booking → visit → invoice workflow), Ruff, Vitest, `tsc --noEmit`, GitHub Actions, Docker |

## Quick start

### With Docker

```bash
docker compose up --build
```

Open **http://localhost:3000**. The API runs on http://localhost:8000 (interactive docs at `/docs`).

### Local development

```bash
# Backend
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000

# Frontend (second terminal)
cd frontend
npm install
npm run dev
```

The database is created and filled with demo data on first start.

### Demo accounts

All demo accounts use the password `afia12345`. The sign-in page has one-click buttons for each.

| Role | Email | Can |
|---|---|---|
| Doctor | `doctor@afia.dev` | Run consultations, write and sign visit notes, use the AI assistant |
| Reception | `reception@afia.dev` | Register patients, book and check in, take payments |
| Admin | `admin@afia.dev` | Everything, plus the audit log |

## Configuration

Settings are read from environment variables or `backend/.env` (see [`backend/.env.example`](backend/.env.example)).

| Variable | Default | Purpose |
|---|---|---|
| `AFIA_DATABASE_URL` | `sqlite:///./afia.db` | SQLAlchemy database URL |
| `AFIA_SECRET_KEY` | dev value | JWT signing key: **change it in production** |
| `AFIA_CORS_ORIGINS` | `["http://localhost:3000"]` | Allowed web origins |
| `AFIA_OPENING_HOUR` / `AFIA_CLOSING_HOUR` | `8` / `18` | Clinic opening hours |
| `AFIA_SLOT_MINUTES` | `15` | Booking grid |
| `AFIA_CURRENCY` / `AFIA_TAX_RATE` | `JOD` / `0` | Billing |
| `AFIA_AI_PROVIDER` | `auto` | `auto`, `openai` or `mock` (offline engine) |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` | – | Any OpenAI-compatible endpoint |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | API URL used by the web app |

## API overview

| Area | Endpoints |
|---|---|
| Auth & staff | `POST /api/auth/login` · `GET /api/auth/me` · `GET /api/doctors` · `GET /api/services` |
| Patients | `GET /api/patients` · `POST /api/patients` · `GET /api/patients/{id}` · `PATCH /api/patients/{id}` |
| Scheduling | `GET /api/appointments` · `POST /api/appointments` · `PATCH /api/appointments/{id}` · `POST /api/appointments/{id}/status` · `GET /api/availability` |
| Visits | `GET /api/visits/{id}` · `PUT /api/visits/{id}` · `POST /api/visits/{id}/sign` |
| AI | `POST /api/ai/visit-assist` · `POST /api/ai/interactions` · `GET /api/ai/icd` · `GET /api/drugs` |
| Billing | `GET /api/invoices` · `GET /api/invoices/{id}` · `POST /api/invoices/{id}/pay` · `POST /api/invoices/{id}/void` |
| Management | `GET /api/dashboard` · `GET /api/audit` |

Full interactive documentation is served at **`/docs`** (Swagger UI).

## Project structure

```
afia-clinic/
├── backend/
│   ├── app/
│   │   ├── clinical/      # assistant, vitals, interactions, ICD-10, LLM provider
│   │   ├── routers/       # appointments, patients, visits, billing, dashboard, auth
│   │   ├── scheduling.py  # opening hours, slots, status machine
│   │   ├── models.py      # SQLAlchemy models
│   │   └── seed.py        # demo clinic
│   └── tests/             # pytest suite
├── frontend/
│   └── src/
│       ├── app/           # sign-in and /app/* pages
│       ├── components/    # UI kit, shell, charts, status badges, drawer
│       └── lib/           # API client, i18n dictionaries, providers, formatters
├── docs/screenshots/
└── docker-compose.yml
```

## Testing

```bash
cd backend && ruff check . && pytest -q
cd frontend && npm run typecheck && npm test && npm run build
```

CI runs all of the above on every push, on Python 3.11 and 3.12, and builds both Docker images.

---

<div dir="rtl">

## نظرة عامة

**عيادة عافية** نظام متكامل لإدارة العيادات متعددة الأطباء: يحجز الاستقبال المواعيد ويسجّل وصول المرضى، ويكتب الطبيب ملاحظات الزيارة بمساعدة مساعد طبي ذكي، ويُحصّل مكتب الاستقبال المدفوعات. وكل اطلاع على سجل طبي يُحفظ في سجل التدقيق.

### أبرز المزايا

- 🗓️ **جدولة ذكية**: تقويم أسبوعي لكل طبيب أو للعيادة كاملة، ومواعيد متاحة لحظيًا، ومنع الحجز المزدوج، ومراحل واضحة للموعد من الحجز حتى الإتمام.
- 🩺 **سجل طبي إلكتروني**: الحساسية والأمراض المزمنة والأدوية والعلامات الحيوية مع رسوم بيانية لتطوّرها، والتحاليل والزيارات والفواتير.
- 🤖 **مساعد طبي ذكي**: ينبّه إلى العلامات الحيوية غير الطبيعية، ويفحص التداخلات الدوائية والحساسية **أثناء كتابة الوصفة**، ويقترح رموز ICD-10، ويكتب ملخّصًا للطبيب وملخّصًا مبسّطًا للمريض.
- 💳 **الفوترة**: تصدر الفاتورة تلقائيًا عند توقيع الزيارة، مع الدفع النقدي أو بالبطاقة أو التأمين أو التحويل، ومتابعة الفواتير المتأخرة.
- 🛡️ **سجل التدقيق والصلاحيات**: مدير وطبيب وموظف استقبال، لكلٍّ صلاحياته.
- 🌍 **واجهة عربية وإنجليزية كاملة** مع دعم الاتجاه من اليمين إلى اليسار، و**وضع داكن**.

### التشغيل السريع

</div>

```bash
docker compose up --build
```

<div dir="rtl">

ثم افتح **http://localhost:3000** واختر أحد الحسابات التجريبية من صفحة الدخول. كلمة المرور لجميعها: `afia12345`.

> ⚠️ هذا مشروع لعرض المهارات، وليس جهازًا طبيًا. لا تعتمد عليه في قرارات علاجية حقيقية.

</div>

## License

[MIT](LICENSE)
