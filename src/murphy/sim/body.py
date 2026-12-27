"""The satellite's physical parts: the real battery level and temperature."""

import math

BATTERY_CAPACITY_WH = 20.0
SOLAR_POWER_W = 9.0  # made by the panels, only in sun
POWER_USE_W = 5.0  # used by the electronics, all the time

SUN_TEMPERATURE_C = 40.0  # where it would settle if it stayed in sun
SHADOW_TEMPERATURE_C = -20.0  # where it would settle if it stayed in shadow
THERMAL_TIME_S = 40 * 60  # bigger means it heats and cools more slowly


class Body:
    """Holds the true values. The brain only ever sees sensor readings of them."""

    def __init__(self, battery_percent: float = 100.0, temperature: float = 20.0) -> None:
        self.battery_wh = BATTERY_CAPACITY_WH * battery_percent / 100
        self.temperature = temperature  # degrees C

    @property
    def battery_percent(self) -> float:
        return 100 * self.battery_wh / BATTERY_CAPACITY_WH

    def tick(self, seconds: int, in_sun: bool) -> None:
        """Charge and warm up in sun, drain and cool down in shadow."""
        self._update_battery(seconds, in_sun)
        self._update_temperature(seconds, in_sun)

    def _update_battery(self, seconds: int, in_sun: bool) -> None:
        solar_power = SOLAR_POWER_W if in_sun else 0.0
        net_power = solar_power - POWER_USE_W
        new_level = self.battery_wh + net_power * seconds / 3600
        self.battery_wh = min(max(new_level, 0.0), BATTERY_CAPACITY_WH)

    def _update_temperature(self, seconds: int, in_sun: bool) -> None:
        target = SUN_TEMPERATURE_C if in_sun else SHADOW_TEMPERATURE_C
        gap_left = math.exp(-seconds / THERMAL_TIME_S)
        self.temperature = target + (self.temperature - target) * gap_left
