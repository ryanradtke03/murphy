from dataclasses import replace

import pytest

from murphy.engine.murphy import fly
from murphy.engine.plan import make_plan
from murphy.engine.planted import BUGS_BY_NAME, installed
from murphy.engine.shrink import shrink


def test_shrinks_to_only_the_events_that_matter():
    plan = make_plan(95)
    with installed(BUGS_BY_NAME["one-id"]):
        small = shrink(plan)

        assert len(small.events) < len(plan.events)
        assert fly(small).rule == fly(plan).rule
        for skip in range(len(small.events)):
            fewer = small.events[:skip] + small.events[skip + 1 :]
            result = fly(replace(small, events=fewer))
            assert result is None or result.rule != fly(plan).rule


def test_refuses_a_mission_that_did_not_fail():
    with pytest.raises(ValueError):
        shrink(make_plan(1))
