"""Flies a mission in the simulator and keeps everything the ground saw.

The dashboard's dev server runs this file: a JSON request comes in on stdin and the
answer goes out on stdout. {"plan": 42} asks for Murphy's plan for mission 42.
{"fly": {...a plan...}, "orbits": 1, "bug": "one-id"} flies one. "orbits" is 1 or 2, and
2 if left out. "bug" can be left out too.
"""

import json
import sys
from contextlib import ExitStack
from dataclasses import asdict
from typing import Optional
from unittest.mock import patch

from murphy.engine.mission import Mission
from murphy.engine.plan import (
    BreakLink,
    CutPower,
    Event,
    Plan,
    Reboot,
    Send,
    SkewSensor,
    StickSensor,
    make_plan,
)
from murphy.engine.planted import BUGS
from murphy.engine.rules import ANSWERS, Referee
from murphy.link.commands import Action
from murphy.link.memory import Fault, Kind
from murphy.sim.world import ORBIT_SECONDS

# Murphy's own missions last one orbit. The dashboard can fly on for a second one, and nothing
# in the first changes, so the results screen and docs/bug-log.md still match.
MOST_ORBITS = 2
SENSORS = ["battery_a", "battery_b", "temperature_a", "temperature_b"]
MOST_EVENTS = 200


def event_to_json(second: int, event: Event) -> dict:
    if isinstance(event, Send):
        return {"at": second, "do": "send", "what": event.action.name.lower()}
    if isinstance(event, BreakLink):
        fault = event.fault
        return {"at": second, "do": fault.kind.value, "what": event.link, "amount": fault.amount}
    if isinstance(event, StickSensor):
        return {"at": second, "do": "stick", "what": event.sensor}
    if isinstance(event, SkewSensor):
        return {"at": second, "do": "skew", "what": event.sensor, "amount": event.offset}
    if isinstance(event, Reboot):
        return {"at": second, "do": "reboot"}
    return {"at": second, "do": "cut_power"}


def event_from_json(data: dict) -> tuple[int, Event]:
    second, do, what = int(data["at"]), data["do"], data.get("what")
    if not 0 <= second < MOST_ORBITS * ORBIT_SECONDS:
        raise ValueError(f"no such second: {second}")
    if do == "send":
        return second, Send(Action[what.upper()])
    if do == "reboot":
        return second, Reboot()
    if do == "cut_power":
        return second, CutPower()
    if do in ("stick", "skew"):
        if what not in SENSORS:
            raise ValueError(f"no such sensor: {what}")
        return second, StickSensor(what) if do == "stick" else SkewSensor(what, float(data["amount"]))
    if what not in ("uplink", "downlink"):
        raise ValueError(f"no such link: {what}")
    return second, BreakLink(what, Fault(Kind(do), int(data.get("amount") or 0)))


def plan_to_json(plan: Plan) -> dict:
    return {
        "seed": plan.seed,
        "battery": plan.battery_percent,
        "start": plan.start_time,
        "events": [event_to_json(second, event) for second, event in plan.events],
    }


def plan_from_json(data: dict) -> Plan:
    if len(data["events"]) > MOST_EVENTS:
        raise ValueError(f"at most {MOST_EVENTS} events")
    battery, start = float(data["battery"]), int(data["start"])
    if not 0 <= battery <= 100 or not 0 <= start < ORBIT_SECONDS:
        raise ValueError("the battery or the starting point is out of range")
    events = sorted(map(event_from_json, data["events"]), key=lambda item: item[0])
    return Plan(int(data["seed"]), battery, start, tuple(events))


def record(plan: Plan, bug_name: Optional[str] = None, orbits: int = MOST_ORBITS) -> dict:
    """Fly a whole plan, on flight software with a planted bug if one is named."""
    if orbits not in range(1, MOST_ORBITS + 1):
        raise ValueError(f"a mission can't last {orbits} orbits")
    changes = () if bug_name is None else next(b.changes for b in BUGS if b.name == bug_name)
    with ExitStack() as stack:
        for where, attribute, broken in changes:
            stack.enter_context(patch.object(where, attribute, broken))
        return _record(plan, orbits * ORBIT_SECONDS)


def _record(plan: Plan, duration: int) -> dict:
    mission = Mission(plan.seed, plan.battery_percent, plan.start_time)
    ground = mission.ground
    referee = Referee(mission)
    commands: dict[int, dict] = {}  # by command ID
    waiting = list(reversed(plan.events))
    broken = None

    for second in range(duration):
        while waiting and waiting[-1][0] <= second:
            waiting.pop()[1].apply(mission)
        for command_id, sent in ground.sent.items():
            if command_id not in commands:
                name = sent.command.action.name.lower()
                commands[command_id] = {
                    "action": name, "sent": second, "answered": None, "result": None,
                }
        try:
            mission.tick()
        except Exception as error:  # crashed software can't fly on
            crash = f"crashed: {type(error).__name__}: {error}"
            broken = broken or {"at": second, "rule": ANSWERS, "details": crash}
            duration = second
            break
        if broken is None:  # Murphy stops at the first broken rule, but the flight goes on
            found = referee.check()
            broken = found and {"at": second, "rule": found[0], "details": found[1]}
        for command_id, reply in ground.replies.items():
            command = commands.get(command_id)
            if command and command["answered"] is None:
                command["answered"] = second + 1
                command["result"] = reply.result.name.lower()

    # A delayed report can land after newer ones, or twice. Keep one of each, in order.
    reports = {report.time: asdict(report) for report in ground.telemetry}
    ordered = [reports[time] for time in sorted(reports)]
    for report in ordered:
        report["time"] -= plan.start_time  # seconds into the mission, not into the orbit
    # One list per field is about a third the size of one object per report.
    fields = ordered[0] if ordered else {}
    return {
        "start": plan.start_time,
        "duration": duration,
        "broken": broken,
        "commands": list(commands.values()),
        "telemetry": {field: [report[field] for report in ordered] for field in fields},
    }


def main() -> None:
    request = json.load(sys.stdin)
    if "plan" in request:
        answer = plan_to_json(make_plan(int(request["plan"])))
    else:
        answer = record(plan_from_json(request["fly"]), request.get("bug"), request.get("orbits", MOST_ORBITS))
    json.dump(answer, sys.stdout, separators=(",", ":"))


if __name__ == "__main__":
    main()
