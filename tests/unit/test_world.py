import pytest

from murphy.sim.world import ORBIT_SECONDS, SHADOW_SECONDS, SUN_SECONDS, World


def test_mission_starts_at_zero_in_sun():
    world = World()

    assert world.time == 0
    assert world.in_sun


def test_tick_adds_up():
    world = World()

    world.tick(10)
    world.tick(5)

    assert world.time == 15


def test_time_cannot_go_backwards():
    world = World()
    world.tick(10)

    with pytest.raises(ValueError):
        world.tick(-1)

    assert world.time == 10


@pytest.mark.parametrize(
    "time, expected_in_sun",
    [
        (SUN_SECONDS - 1, True),  # last second of sun
        (SUN_SECONDS, False),  # first second of shadow
        (ORBIT_SECONDS - 1, False),  # last second of shadow
        (ORBIT_SECONDS, True),  # next orbit begins, back in sun
    ],
)
def test_sun_and_shadow_switch_on_the_exact_second(time, expected_in_sun):
    world = World()

    world.tick(time)

    assert world.in_sun == expected_in_sun


def test_one_orbit_has_35_minutes_of_shadow():
    world = World()
    shadow_seconds = 0

    for _ in range(ORBIT_SECONDS):
        if not world.in_sun:
            shadow_seconds += 1
        world.tick(1)

    assert shadow_seconds == SHADOW_SECONDS == 35 * 60
