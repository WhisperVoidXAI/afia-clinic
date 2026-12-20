from datetime import datetime, timedelta

import pytest

from app.models import AppointmentStatus as S
from app.scheduling import SchedulingError, can_transition, validate_window
from tests.conftest import free_day


def test_opening_hours_and_closing_day():
    day = free_day()
    validate_window(
        datetime.combine(day, datetime.min.time()).replace(hour=9),
        datetime.combine(day, datetime.min.time()).replace(hour=9, minute=20),
    )
    with pytest.raises(SchedulingError, match="Outside opening hours"):
        validate_window(
            datetime.combine(day, datetime.min.time()).replace(hour=7),
            datetime.combine(day, datetime.min.time()).replace(hour=7, minute=30),
        )
    friday = day + timedelta(days=(4 - day.weekday()) % 7)
    with pytest.raises(SchedulingError, match="Fridays"):
        validate_window(
            datetime.combine(friday, datetime.min.time()).replace(hour=10),
            datetime.combine(friday, datetime.min.time()).replace(hour=10, minute=20),
        )


def test_status_machine():
    assert can_transition(S.scheduled, S.checked_in)
    assert can_transition(S.checked_in, S.in_progress)
    assert not can_transition(S.scheduled, S.completed)
    assert not can_transition(S.completed, S.cancelled)
    assert can_transition(S.no_show, S.scheduled)
