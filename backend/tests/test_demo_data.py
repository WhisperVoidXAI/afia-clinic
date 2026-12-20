"""Invariants of the seeded demo clinic and of the billing / records endpoints the UI relies on."""

import re
from datetime import date


def test_seeded_invoices_are_numbered_chronologically(client, reception):
    billing = client.get("/api/invoices", headers=reception).json()
    assert billing["summary"]["count"] > 500
    today = date.today().isoformat()
    past = [i for i in billing["items"] if i["issued_at"][:10] < today]  # untouched by other tests
    numbers = [int(re.fullmatch(r"INV-\d{4}-(\d{5})", i["number"]).group(1)) for i in past]
    assert len(numbers) > 50 and numbers == sorted(set(numbers), reverse=True)  # newest first, issue order
    issued = [i["issued_at"] for i in billing["items"]]
    assert issued == sorted(issued, reverse=True)


def test_live_queue_reports_realistic_waiting_times(client, reception):
    queue = client.get("/api/dashboard", headers=reception).json()["queue"]
    assert all(0 <= q["waiting_min"] <= 60 for q in queue if q["status"] == "checked_in")


def test_void_and_pay_rules(client, reception, admin):
    unpaid = client.get("/api/invoices", headers=reception, params={"status": "unpaid"}).json()["items"]
    target = unpaid[0]
    voided = client.post(f"/api/invoices/{target['id']}/void", headers=reception)
    assert voided.status_code == 200 and voided.json()["status"] == "void"
    assert (
        client.post(f"/api/invoices/{target['id']}/pay", headers=reception, json={"method": "cash"}).status_code == 409
    )
    assert (
        client.post(f"/api/invoices/{target['id']}/pay", headers=reception, json={"method": "bitcoin"}).status_code
        == 422
    )
    latest = client.get("/api/audit", headers=admin, params={"limit": 1}).json()[0]
    assert (latest["action"], latest["entity"], latest["entity_id"]) == ("void", "invoice", target["id"])


def test_patient_update_feeds_clinical_checks(client, reception, doctor):
    patient = client.get("/api/patients", headers=reception, params={"size": 1, "sort": "name"}).json()["items"][0]
    updated = client.patch(
        f"/api/patients/{patient['id']}", headers=reception, json={"allergies": ["Penicillin"], "insurance": "MedNet"}
    ).json()
    assert updated["allergies"] == ["Penicillin"] and updated["insurance"] == "MedNet"
    check = client.post(
        "/api/ai/interactions", headers=doctor, json={"drugs": ["amoxicillin"], "allergies": updated["allergies"]}
    ).json()
    assert check["interactions"] and check["interactions"][0]["severity"] == "allergy"
