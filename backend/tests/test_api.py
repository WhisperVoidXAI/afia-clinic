from datetime import datetime

from tests.conftest import free_day


def _patient(client, reception, **overrides):
    body = {
        "first_name": "Test",
        "last_name": "Patient",
        "gender": "Female",
        "date_of_birth": "1980-05-17",
        "phone": "+962 79 000 0001",
        "allergies": ["Penicillin"],
        "medications": ["warfarin"],
    } | overrides
    r = client.post("/api/patients", headers=reception, json=body)
    assert r.status_code == 201, r.text
    return r.json()


def test_roles_and_auth(client, reception):
    assert client.get("/api/dashboard").status_code == 401
    assert client.post("/api/auth/login", json={"email": "doctor@afia.dev", "password": "x"}).status_code == 401
    assert client.get("/api/audit", headers=reception).status_code == 403
    assert {d["specialty"] for d in client.get("/api/doctors", headers=reception).json()} >= {"Cardiology"}


def test_patient_search_pagination_and_duplicates(client, reception):
    page = client.get("/api/patients", headers=reception, params={"size": 5, "page": 2, "sort": "name"}).json()
    assert page["total"] >= 140 and len(page["items"]) == 5 and page["page"] == 2
    one = page["items"][0]
    found = client.get("/api/patients", headers=reception, params={"q": one["mrn"]}).json()["items"]
    assert [p["id"] for p in found] == [one["id"]]
    created = _patient(client, reception, phone="+962 79 555 1234")
    assert created["mrn"].startswith("AF-") and created["age"] >= 40
    dup = client.post(
        "/api/patients",
        headers=reception,
        json={
            "first_name": "Other",
            "last_name": "Name",
            "gender": "Male",
            "date_of_birth": "1980-05-17",
            "phone": "+962 79 555 1234",
        },
    )
    assert dup.status_code == 409
    future = client.post(
        "/api/patients",
        headers=reception,
        json={
            "first_name": "A",
            "last_name": "B",
            "gender": "Male",
            "date_of_birth": "2999-01-01",
            "phone": "+96279000",
        },
    )
    assert future.status_code == 422


def test_full_visit_workflow(client, reception, doctor, admin):
    patient = _patient(client, reception, phone="+962 79 777 0000")
    doc_id = client.get("/api/auth/me", headers=doctor).json()["id"]
    service = next(s for s in client.get("/api/services", headers=reception).json() if s["code"] == "CONS")
    day = free_day()
    slots = client.get(
        "/api/availability",
        headers=reception,
        params={"doctor_id": doc_id, "day": day.isoformat(), "service_id": service["id"]},
    ).json()["slots"]
    assert slots[0] == "08:00" and slots[-1] == "17:30"  # 20-min service on a 15-min grid, closing 18:00

    start = datetime.fromisoformat(f"{day.isoformat()}T10:00")
    booking = {
        "patient_id": patient["id"],
        "doctor_id": doc_id,
        "service_id": service["id"],
        "starts_at": start.isoformat(),
        "reason": "Sore throat",
    }
    appt = client.post("/api/appointments", headers=reception, json=booking)
    assert appt.status_code == 201, appt.text
    appt_id = appt.json()["id"]
    clash = client.post("/api/appointments", headers=reception, json=booking | {"starts_at": f"{day}T10:10:00"})
    assert clash.status_code == 409 and "already has an appointment" in clash.json()["detail"]
    assert (
        client.post("/api/appointments", headers=reception, json=booking | {"starts_at": f"{day}T19:00:00"}).status_code
        == 422
    )
    assert (
        client.post(
            "/api/appointments", headers=reception, json=booking | {"starts_at": "2020-01-05T10:00:00"}
        ).status_code
        == 422
    )
    after = client.get(
        "/api/availability",
        headers=reception,
        params={"doctor_id": doc_id, "day": day.isoformat(), "service_id": service["id"]},
    ).json()
    assert not {"09:45", "10:00", "10:15"} & set(after["slots"]) and "10:30" in after["slots"]

    moved = client.patch(f"/api/appointments/{appt_id}", headers=reception, json={"starts_at": f"{day}T11:00:00"})
    assert moved.json()["starts_at"].endswith("11:00:00")

    status = lambda s, h=reception: client.post(f"/api/appointments/{appt_id}/status", headers=h, json={"status": s})  # noqa: E731
    assert status("completed").status_code == 409
    assert status("checked_in").status_code == 200
    assert status("in_progress").status_code == 403  # receptionists cannot start a consultation
    started = status("in_progress", doctor)
    visit_id = started.json()["visit_id"]
    assert visit_id

    assert client.post(f"/api/visits/{visit_id}/sign", headers=doctor).status_code == 422
    note = {
        "subjective": "Sore throat for 3 days",
        "objective": "Tonsillar exudate",
        "assessment": "Pharyngitis",
        "plan": "Antibiotics and fluids",
        "vitals": {"bp_systolic": 150, "bp_diastolic": 95, "temperature": 38.5},
        "diagnoses": [{"code": "J02.9", "label": "Acute pharyngitis"}],
        "prescriptions": [
            {"drug": "amoxicillin", "dose": "500 mg", "frequency": "3 times daily"},
            {"drug": "ibuprofen", "dose": "400 mg", "frequency": "3 times daily"},
        ],
    }
    saved = client.put(f"/api/visits/{visit_id}", headers=doctor, json=note).json()
    assert len(saved["prescriptions"]) == 2 and saved["vitals"]["temperature"] == 38.5

    assist = client.post("/api/ai/visit-assist", headers=doctor, json={"visit_id": visit_id}).json()
    assert {i["severity"] for i in assist["interactions"]} >= {"allergy", "major"}
    assert any(f["key"] == "bp" for f in assist["vital_flags"])
    assert client.post("/api/ai/visit-assist", headers=reception, json={"visit_id": visit_id}).status_code == 403

    signed = client.post(f"/api/visits/{visit_id}/sign", headers=doctor).json()
    assert signed["signed_at"] and signed["invoice_id"]
    assert client.put(f"/api/visits/{visit_id}", headers=doctor, json={"plan": "x"}).status_code == 409
    appointments = client.get("/api/appointments", headers=reception, params={"start": day.isoformat()}).json()
    assert next(a for a in appointments if a["id"] == appt_id)["status"] == "completed"

    invoice = client.get(f"/api/invoices/{signed['invoice_id']}", headers=reception).json()
    assert invoice["status"] == "unpaid" and invoice["total"] == service["price"]
    paid = client.post(f"/api/invoices/{invoice['id']}/pay", headers=reception, json={"method": "card"}).json()
    assert paid["status"] == "paid" and paid["payment_method"] == "card"
    assert (
        client.post(f"/api/invoices/{invoice['id']}/pay", headers=reception, json={"method": "card"}).status_code == 409
    )
    assert client.post(f"/api/invoices/{invoice['id']}/void", headers=reception).status_code == 409

    profile = client.get(f"/api/patients/{patient['id']}", headers=doctor).json()
    assert profile["visits"][0]["id"] == visit_id and profile["balance_due"] == 0
    actions = {e["action"] for e in client.get("/api/audit", headers=admin, params={"limit": 100}).json()}
    assert {"sign", "payment", "ai_assist", "view"} <= actions


def test_dashboard_and_billing_summary(client, reception):
    d = client.get("/api/dashboard", headers=reception).json()
    assert d["kpis"]["patients_total"] >= 140 and 0 <= d["kpis"]["no_show_rate"] < 20
    assert len(d["appointments_per_day"]) == 14 and len(d["doctors"]) == 4
    assert all(q["status"] in {"checked_in", "in_progress"} for q in d["queue"])
    billing = client.get("/api/invoices", headers=reception, params={"status": "overdue"}).json()
    assert all(i["status"] == "overdue" for i in billing["items"])
    assert billing["summary"]["outstanding"] >= billing["summary"]["overdue"]


def test_interaction_and_icd_endpoints(client, doctor):
    r = client.post("/api/ai/interactions", headers=doctor, json={"drugs": ["lisinopril", "spironolactone"]}).json()
    assert r["interactions"][0]["severity"] == "major"
    assert client.get("/api/ai/icd", headers=doctor, params={"q": "asthma wheeze"}).json()[0]["code"] == "J45.909"
