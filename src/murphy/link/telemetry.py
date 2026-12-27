"""What the satellite reports to the ground, about once a second."""

from dataclasses import dataclass
from enum import IntEnum


class Mode(IntEnum):
    NORMAL = 0
    SAFE = 1


@dataclass(frozen=True)
class Telemetry:
    """Whole numbers in the units of docs/telemetry-format.md."""

    sequence: int  # goes up by 1 each time, so the ground can spot gaps
    time: int  # seconds
    battery_a_mv: int  # millivolts
    battery_b_mv: int
    solar_mw: int  # milliwatts
    temperature_a_centi_c: int  # hundredths of a degree C
    temperature_b_centi_c: int
    mode: Mode
