from murphy.engine.orbit import fly_orbit
from murphy.link.telemetry import Mode


def test_normal_orbit_never_enters_safe_mode():
    assert all(report.mode == Mode.NORMAL for report in fly_orbit(seed=7).ground.telemetry)


def test_stuck_battery_sensor_ends_in_safe_mode():
    reports = fly_orbit(seed=7, stick_battery_at=1800).ground.telemetry

    assert reports[1799].mode == Mode.NORMAL
    assert reports[-1].mode == Mode.SAFE
