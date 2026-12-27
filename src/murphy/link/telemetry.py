"""What the satellite reports to the ground, about once a second."""

from dataclasses import dataclass
from enum import IntEnum


class Mode(IntEnum):
    NORMAL = 0
    SAFE = 1


@dataclass(frozen=True)
class Telemetry:
    """Whole numbers in the same units as the packet format in the spec."""

    sequence: int  # goes up by 1 each time, so the ground can spot gaps
    time: int  # seconds
    battery_mv: int  # millivolts
    solar_mw: int  # milliwatts
    temperature_centi_c: int  # hundredths of a degree C
    mode: Mode
