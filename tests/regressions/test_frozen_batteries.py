from murphy.engine.mission import Mission
from murphy.engine.murphy import fly
from murphy.engine.plan import Plan, Reboot, StickSensor
from murphy.link.telemetry import Mode

BOTH_FREEZE = ((1, StickSensor("battery_a")), (1, StickSensor("battery_b")))


def test_both_batteries_frozen_never_hides_a_low_battery():
    """Bug 2 in docs/bug-log.md. Starts in shadow, so the real battery drains."""
    assert fly(Plan(1, 25.0, 3300, BOTH_FREEZE)) is None


def test_a_reboot_does_not_make_frozen_sensors_trusted_again():
    assert fly(Plan(1, 25.0, 3300, BOTH_FREEZE + ((1700, Reboot()),))) is None


def test_a_reboot_does_clear_sensors_that_work_again():
    mission = Mission(seed=1)
    mission.tick()
    mission.battery_a.stuck = mission.battery_b.stuck = True
    for _ in range(20):
        mission.tick()
    assert mission.brain.mode == Mode.SAFE

    mission.battery_a.stuck = mission.battery_b.stuck = False
    mission.reboot()
    for _ in range(12):
        mission.tick()
    assert mission.brain.mode == Mode.NORMAL
