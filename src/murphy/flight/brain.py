"""The flight software: reads the sensors and decides which mode to be in.

It never sees the true battery level or temperature, only what the sensors say.
"""

from dataclasses import dataclass

from murphy.link.telemetry import Mode, Telemetry

# What the flight software believes about its battery.
BATTERY_EMPTY_V = 6.0
BATTERY_FULL_V = 8.4

ENTER_SAFE_PERCENT = 20.0
# Higher than the enter level, so noise around 20% can't flip the mode back and forth.
LEAVE_SAFE_PERCENT = 30.0

# How far apart a pair of sensors can be. Normal noise stays well inside these.
MAX_BATTERY_GAP_V = 0.1  # about 4% of charge
MAX_TEMPERATURE_GAP_C = 3.0


@dataclass(frozen=True)
class Readings:
    """Everything the sensors told the brain this tick."""

    battery_a_v: float
    battery_b_v: float
    temperature_a_c: float
    temperature_b_c: float
    solar_w: float


class Brain:
    def __init__(self) -> None:
        self.mode = Mode.NORMAL
        self.sensor_fault = False  # once True, stays True until a reboot
        self._sequence = 0

    def tick(self, time: int, readings: Readings) -> Telemetry:
        """Take one set of readings, pick the mode, and report to the ground."""
        # Trust the lower battery sensor: being too careful is the safe mistake.
        battery_v = min(readings.battery_a_v, readings.battery_b_v)

        if self._sensors_disagree(readings):
            self.sensor_fault = True
        self.mode = self._choose_mode(_battery_percent(battery_v))

        report = Telemetry(
            sequence=self._sequence,
            time=time,
            battery_mv=round(battery_v * 1000),
            # In shadow, noise can dip below zero, which the packet can't hold.
            solar_mw=max(0, round(readings.solar_w * 1000)),
            temperature_centi_c=round(readings.temperature_a_c * 100),
            mode=self.mode,
        )
        self._sequence += 1
        return report

    def _choose_mode(self, battery_percent: float) -> Mode:
        if self.sensor_fault or battery_percent < ENTER_SAFE_PERCENT:
            return Mode.SAFE
        if battery_percent > LEAVE_SAFE_PERCENT:
            return Mode.NORMAL
        return self.mode  # between the two levels, stay as we are

    @staticmethod
    def _sensors_disagree(readings: Readings) -> bool:
        battery_gap = abs(readings.battery_a_v - readings.battery_b_v)
        temperature_gap = abs(readings.temperature_a_c - readings.temperature_b_c)
        return battery_gap > MAX_BATTERY_GAP_V or temperature_gap > MAX_TEMPERATURE_GAP_C


def _battery_percent(volts: float) -> float:
    return 100 * (volts - BATTERY_EMPTY_V) / (BATTERY_FULL_V - BATTERY_EMPTY_V)
