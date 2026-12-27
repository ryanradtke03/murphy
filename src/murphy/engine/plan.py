"""Makes up a random mission: what the ground asks for, and everything that goes wrong.

A plan is a plain list of events, so it can be printed, replayed or cut down.
"""

import random
from dataclasses import dataclass
from typing import Union

from murphy.engine.mission import Mission
from murphy.link.commands import Action
from murphy.link.memory import Fault, Kind
from murphy.sim.world import ORBIT_SECONDS

MISSION_SECONDS = ORBIT_SECONDS
LONGEST_DELAY = 60  # seconds a packet can be late, longer than a reboot


@dataclass(frozen=True)
class Send:
    """The ground sends a command."""

    action: Action

    def apply(self, mission: Mission) -> None:
        mission.ground.send(self.action)

    def __str__(self) -> str:
        return f"ground sends {self.action.name.lower()}"


@dataclass(frozen=True)
class BreakLink:
    """The next packet on one link gets damaged, lost, delayed or repeated."""

    link: str  # "uplink" or "downlink"
    fault: Fault

    def apply(self, mission: Mission) -> None:
        getattr(mission, self.link).break_next(self.fault)

    def __str__(self) -> str:
        kind, amount = self.fault.kind, self.fault.amount
        details = {
            Kind.DROP: "",
            Kind.DELAY: f" by {amount}s",
            Kind.DUPLICATE: f", copy arrives {amount}s later",
            Kind.CORRUPT: f", bit {amount}",
        }
        return f"{self.link} will {kind.value} its next packet{details[kind]}"


@dataclass(frozen=True)
class StickSensor:
    """A sensor freezes on its last reading for the rest of the mission."""

    sensor: str

    def apply(self, mission: Mission) -> None:
        getattr(mission, self.sensor).stuck = True

    def __str__(self) -> str:
        return f"{self.sensor} gets stuck"


@dataclass(frozen=True)
class SkewSensor:
    """A sensor reads wrong by a fixed amount for the rest of the mission."""

    sensor: str
    offset: float  # volts, degrees C or watts

    def apply(self, mission: Mission) -> None:
        getattr(mission, self.sensor).offset = self.offset

    def __str__(self) -> str:
        return f"{self.sensor} reads wrong by {self.offset:+.2f}"


@dataclass(frozen=True)
class Reboot:
    """The satellite restarts without being asked."""

    def apply(self, mission: Mission) -> None:
        mission.reboot()

    def __str__(self) -> str:
        return "satellite reboots by itself"


@dataclass(frozen=True)
class CutPower:
    """The next command is saved, then the power goes before it can run."""

    def apply(self, mission: Mission) -> None:
        mission.cut_power_during_next_command()

    def __str__(self) -> str:
        return "power will cut out during the next command"


Event = Union[Send, BreakLink, StickSensor, SkewSensor, Reboot, CutPower]


@dataclass(frozen=True)
class Plan:
    seed: int  # also decides the sensor noise
    battery_percent: float
    start_time: int  # where in the orbit it begins
    events: tuple[tuple[int, Event], ...]  # (seconds into the mission, event), in order


def make_plan(seed: int) -> Plan:
    """The same seed always gives the same plan."""
    rng = random.Random(f"plan {seed}")  # kept apart from the sensor noise
    events: list[tuple[int, Event]] = []

    for _ in range(rng.randint(3, 12)):
        second = rng.randrange(MISSION_SECONDS)
        # Trouble at the exact moment of a command is where the bad bugs hide, so
        # aim for it. Spread evenly, most faults would only ever hit telemetry.
        if rng.random() < 0.6:
            events += _trouble_around(second, rng)
        events.append((second, Send(rng.choice(list(Action)))))

    for _ in range(rng.randint(0, 3)):
        events.append((rng.randrange(MISSION_SECONDS), _random_sensor_fault(rng)))
    for _ in range(rng.randint(0, 2)):
        events.append((rng.randrange(MISSION_SECONDS), Reboot()))

    events.sort(key=lambda item: item[0])  # keeps trouble ahead of its command
    return Plan(
        seed=seed,
        battery_percent=round(rng.uniform(10, 100), 1),
        start_time=rng.randrange(ORBIT_SECONDS),
        events=tuple(events),
    )


def _trouble_around(second: int, rng: random.Random) -> list[tuple[int, Event]]:
    trouble: list[tuple[int, Event]] = []
    for _ in range(rng.randint(1, 3)):
        kind = rng.choice(["uplink", "downlink", "reboot", "power"])
        if kind == "reboot":
            trouble.append((second + rng.randint(0, 15), Reboot()))
        elif kind == "power":
            trouble.append((second, CutPower()))
        else:
            trouble.append((second, BreakLink(kind, _random_fault(rng))))
    return trouble


def _random_fault(rng: random.Random) -> Fault:
    kind = rng.choice(list(Kind))
    if kind == Kind.DROP:
        return Fault(kind)
    if kind == Kind.CORRUPT:
        return Fault(kind, rng.randrange(12 * 8))  # any bit of a command or reply
    return Fault(kind, rng.randint(1, LONGEST_DELAY))


def _random_sensor_fault(rng: random.Random) -> Event:
    # From slightly off to nonsense, the way a loose wire reads.
    worst = {"battery_a": 10, "battery_b": 10, "temperature_a": 500, "temperature_b": 500}
    sensor = rng.choice(list(worst))
    if rng.random() < 0.5:
        return StickSensor(sensor)
    size = worst[sensor] * rng.random() ** 3  # cubed, so small errors are common
    return SkewSensor(sensor, round(rng.choice([-1, 1]) * size, 2))
