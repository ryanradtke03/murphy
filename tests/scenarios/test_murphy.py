from murphy.engine.murphy import fly, fly_many
from murphy.engine.plan import make_plan
from murphy.engine.planted import BUGS_BY_NAME, fly_with_bug
from murphy.engine.rules import BATTERY_SAFE, IGNORES_DAMAGE, RUNS_ONCE


def test_same_seed_gives_the_same_plan_and_the_same_failure():
    bug = BUGS_BY_NAME["late-safe-mode"]

    assert make_plan(3) == make_plan(3)
    assert make_plan(3) != make_plan(4)
    assert fly_with_bug(bug, 3) == fly_with_bug(bug, 3)


def test_catches_planted_bugs_that_the_real_software_does_not_have():
    for name, seed, rule in [
        ("forgets-ids", 1, RUNS_ONCE),
        ("no-checksum", 2, IGNORES_DAMAGE),
        ("late-safe-mode", 3, BATTERY_SAFE),
    ]:
        assert fly_with_bug(BUGS_BY_NAME[name], seed).rule == rule
        assert fly(make_plan(seed)) is None  # the bug is gone again, and so is the failure


def test_missions_flown_side_by_side_end_the_same_as_one_at_a_time():
    assert list(fly_many(1, 12, workers=3)) == list(fly_many(1, 12, workers=1))
