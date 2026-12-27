"""Breaks the flight software on purpose, to measure how many bugs Murphy catches.

Run it from the repo folder: PYTHONPATH=src python3 -m murphy.engine.planted
Add --only forgets-ids to try one bug, or --missions 200 for a quicker, weaker check.
"""

import argparse
import zlib
from contextlib import ExitStack
from dataclasses import dataclass, replace
from typing import Any, Optional
from unittest.mock import patch

from murphy.engine.murphy import fly
from murphy.engine.plan import make_plan
from murphy.engine.rules import Violation
from murphy.flight import brain
from murphy.flight.brain import Brain, Output
from murphy.link.commands import Action, Reply, Result
from murphy.link.packets import decode

# The real versions, which most bugs below still use for everything they don't break.
_init, _tick, _decide = Brain.__init__, Brain.tick, Brain._decide
_check, _update_mode = Brain._check, Brain._update_mode


def _init_with_empty_storage(self, saved_answers):
    _init(self, {})


def _decide_but_save_later(self, command):
    answer = _decide(self, command)
    self.unsaved = {command.id: self._saved_answers.pop(command.id)}
    return answer


def _tick_that_saves_last_second(self, *args, **kwargs):
    self._saved_answers.update(getattr(self, "unsaved", {}))
    return _tick(self, *args, **kwargs)


def _decide_and_keep_one_id(self, command):
    self._answers.clear()
    self._saved_answers.clear()
    return _decide(self, command)


def _decode_any_checksum(packet):
    data = packet[:-4]
    return decode(data + zlib.crc32(data).to_bytes(4, "big"))


def _use_battery_a_only(self, readings):
    _update_mode(self, replace(readings, battery_b_v=readings.battery_a_v))


def _use_higher_battery(self, readings):
    if self._sensors_disagree(readings):
        self.sensor_fault = True
    higher = max(readings.battery_a_v, readings.battery_b_v)
    _update_mode(self, replace(readings, battery_a_v=higher, battery_b_v=higher))


def _allow_thruster_in_safe_mode(self, action):
    return Result.DONE if action == Action.FIRE_THRUSTER else _check(self, action)


def _tick_without_maybe_replies(self, *args, **kwargs):
    output = _tick(self, *args, **kwargs)
    return Output(output.actions, [p for p in output.packets if not _is_maybe(p)])


def _is_maybe(packet):
    message = decode(packet)
    return isinstance(message, Reply) and message.result == Result.MAYBE_DONE


def _update_mode_every_10_minutes(self, readings):
    if self._sequence % 600 == 0:  # goes up by 1 a second, from 0 at every reboot
        _update_mode(self, readings)


@dataclass(frozen=True)
class PlantedBug:
    name: str
    description: str
    changes: tuple[tuple[Any, str, Any], ...]  # (where, attribute, broken version)


BUGS = [
    PlantedBug("forgets-ids", "Command IDs are lost in a reboot",
               ((Brain, "__init__", _init_with_empty_storage),)),
    PlantedBug("saves-late", "The command ID is saved a second after running it, not before",
               ((Brain, "_decide", _decide_but_save_later),
                (Brain, "tick", _tick_that_saves_last_second))),
    PlantedBug("one-id", "Only the newest command ID is remembered",
               ((Brain, "_decide", _decide_and_keep_one_id),)),
    PlantedBug("no-checksum", "The checksum is never compared",
               ((brain, "decode", _decode_any_checksum),)),
    PlantedBug("one-sensor", "Battery sensor B is ignored",
               ((Brain, "_update_mode", _use_battery_a_only),)),
    PlantedBug("higher-sensor", "The higher battery sensor is trusted, not the lower",
               ((Brain, "_update_mode", _use_higher_battery),)),
    PlantedBug("late-safe-mode", "Safe mode starts at 12% battery, not 20%",
               ((brain, "ENTER_SAFE_PERCENT", 12.0),)),
    PlantedBug("burns-in-safe-mode", "Safe mode refuses photos but still allows the thruster",
               ((Brain, "_check", _allow_thruster_in_safe_mode),)),
    PlantedBug("silent-repeat", "A command repeated after a reboot gets no answer",
               ((Brain, "tick", _tick_without_maybe_replies),)),
    PlantedBug("slow-check", "Sensors are only checked every 10 minutes",
               ((Brain, "_update_mode", _update_mode_every_10_minutes),)),
]


def fly_with_bug(bug: PlantedBug, seed: int) -> Optional[Violation]:
    with ExitStack() as stack:
        for where, attribute, broken in bug.changes:
            stack.enter_context(patch.object(where, attribute, broken))
        return fly(make_plan(seed))


def hunt(bug: PlantedBug, missions: int) -> Optional[tuple[int, Violation]]:
    """Return the first mission that catches the bug, or None if they all miss it.

    A mission that also fails without the bug proves nothing, so it doesn't count.
    """
    for seed in range(1, missions + 1):
        violation = fly_with_bug(bug, seed)
        if violation and fly(make_plan(seed)) is None:
            return seed, violation
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description="Measure how many planted bugs get caught.")
    parser.add_argument("--missions", type=int, default=1000, help="most to try for each bug")
    parser.add_argument("--only", choices=[bug.name for bug in BUGS])
    args = parser.parse_args()

    bugs = [bug for bug in BUGS if args.only in (None, bug.name)]
    caught = 0
    for bug in bugs:
        found = hunt(bug, args.missions)
        if found:
            caught += 1
            seed, violation = found
            print(f"caught  {bug.name}: mission {seed}, {violation.rule} ({violation.details})")
        else:
            print(f"MISSED  {bug.name}: {args.missions} missions, nothing noticed", flush=True)
    print(f"{caught} of {len(bugs)} planted bugs caught")


if __name__ == "__main__":
    main()
