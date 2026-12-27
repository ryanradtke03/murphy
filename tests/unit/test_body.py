from murphy.sim.body import Body
from murphy.sim.world import ORBIT_SECONDS, World


def test_charges_and_warms_in_sun():
    body = Body(battery_percent=50, temperature=20)

    body.tick(60, in_sun=True)

    assert body.battery_percent > 50
    assert body.temperature > 20


def test_drains_and_cools_in_shadow():
    body = Body(battery_percent=50, temperature=20)

    body.tick(60, in_sun=False)

    assert body.battery_percent < 50
    assert body.temperature < 20


def test_battery_stays_between_0_and_100():
    full = Body(battery_percent=100)
    empty = Body(battery_percent=0)

    full.tick(60, in_sun=True)
    empty.tick(60, in_sun=False)

    assert full.battery_percent == 100
    assert empty.battery_percent == 0


def test_a_day_of_normal_orbits_is_survivable():
    world = World()
    body = Body()

    for _ in range(16 * ORBIT_SECONDS):
        body.tick(1, world.in_sun)
        world.tick(1)
        assert body.battery_percent > 80
        assert 0 < body.temperature < 35
