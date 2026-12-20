import os
import tempfile
from datetime import date, timedelta
from pathlib import Path

import pytest

_DB = Path(tempfile.mkdtemp()) / "test.db"
os.environ["AFIA_DATABASE_URL"] = f"sqlite:///{_DB.as_posix()}"
os.environ["AFIA_AI_PROVIDER"] = "mock"
os.environ.pop("OPENAI_API_KEY", None)

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


def _login(client, email):
    r = client.post("/api/auth/login", json={"email": email, "password": "afia12345"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="session")
def doctor(client):
    return _login(client, "doctor@afia.dev")


@pytest.fixture(scope="session")
def reception(client):
    return _login(client, "reception@afia.dev")


@pytest.fixture(scope="session")
def admin(client):
    return _login(client, "admin@afia.dev")


def free_day(start_in: int = 21) -> date:
    """A working day beyond the seeded schedule, so tests book into an empty calendar."""
    day = date.today() + timedelta(days=start_in)
    while day.weekday() == 4:
        day += timedelta(days=1)
    return day
