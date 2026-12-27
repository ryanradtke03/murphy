import pytest

from murphy.flight.brain import Brain, Readings, Storage
from murphy.link.telemetry import Mode


def mode_after(brain, battery=100.0, battery_b=None, temperature=20.0, temperature_b=None):
    """Give the brain one set of readings (battery in percent) and return its mode."""
    volts_a = 6.0 + 2.4 * battery / 100
    volts_b = volts_a if battery_b is None else 6.0 + 2.4 * battery_b / 100
    readings = Readings(
        battery_a_v=volts_a,
        battery_b_v=volts_b,
        temperature_a_c=temperature,
        temperature_b_c=temperature if temperature_b is None else temperature_b,
        solar_w=0.0,
    )
    brain.tick(time=0, readings=readings)
    return brain.mode


def test_enters_safe_mode_below_20_percent_and_leaves_above_30():
    brain = Brain(Storage())

    assert mode_after(brain, battery=21) == Mode.NORMAL
    assert mode_after(brain, battery=19) == Mode.SAFE
    assert mode_after(brain, battery=25) == Mode.SAFE
    assert mode_after(brain, battery=31) == Mode.NORMAL


def test_trusts_the_lower_battery_sensor():
    assert mode_after(Brain(Storage()), battery=21, battery_b=19) == Mode.SAFE
    assert mode_after(Brain(Storage()), battery=19, battery_b=21) == Mode.SAFE


@pytest.mark.parametrize("bad", [{"battery_b": 60}, {"temperature_b": 50.0}])
def test_disagreeing_sensors_mean_safe_mode_until_a_reboot(bad):
    brain = Brain(Storage())

    assert mode_after(brain, **bad) == Mode.SAFE
    assert mode_after(brain) == Mode.SAFE  # they agree again, but one is still suspect
