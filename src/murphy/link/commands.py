"""What the ground can ask the satellite to do, and what it answers."""

from dataclasses import dataclass
from enum import IntEnum


class Action(IntEnum):
    TAKE_PHOTO = 1
    FIRE_THRUSTER = 2
    REBOOT = 3


class Result(IntEnum):
    DONE = 0
    REFUSED = 1  # understood, but not safe to do right now
    MAYBE_DONE = 2  # seen before a reboot, so it may not have finished


@dataclass(frozen=True)
class Command:
    id: int  # chosen by the ground, so a reply can be matched to its command
    action: Action


@dataclass(frozen=True)
class Reply:
    command_id: int
    result: Result
