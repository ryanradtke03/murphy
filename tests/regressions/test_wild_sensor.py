from murphy.engine.mission import Mission
from murphy.link.telemetry import Mode


def test_nonsense_readings_mean_safe_mode_not_a_crash():
    """Bug 1 in docs/bug-log.md, first found by mission 45."""
    mission = Mission(seed=1)
    mission.temperature_a.offset = 400.0  # more than the packet's field can hold
    mission.battery_b.offset = -20.0  # below zero, which the field can't hold either

    mission.tick()

    report = mission.ground.telemetry[-1]
    assert report.mode == Mode.SAFE
    assert report.temperature_a_centi_c == 32_767
    assert report.battery_b_mv == 0
