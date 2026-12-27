"""Fly a few missions in the simulator and save their telemetry for the dashboard.

Run it from the dashboard folder: npm run missions
"""

import json
from dataclasses import asdict
from pathlib import Path

from murphy.engine.mission import Mission
from murphy.link.commands import Action
from murphy.sim.world import ORBIT_SECONDS

OUTPUT = Path(__file__).parent.parent / "public" / "missions"

# "start_at" is the second the dashboard opens on, a little before things get interesting.
MISSIONS = [
    {
        "id": "stuck-sensor",
        "name": "Stuck battery sensor",
        "about": "Battery sensor A freezes 30 minutes in. Once the real battery drops in "
        "shadow, the two sensors stop agreeing and the satellite protects itself.",
        "start_at": 3300,
        "seed": 7,
        "battery_percent": 100.0,
        "stick_battery_at": 1800,
        "commands": [
            (600, Action.TAKE_PHOTO),
            (4200, Action.TAKE_PHOTO),
            (4500, Action.REBOOT),
        ],
    },
    {
        "id": "low-battery",
        "name": "Low battery start",
        "about": "Starts at 15% charge, so it begins in safe mode and leaves once "
        "the sun has charged it past 30%.",
        "start_at": 1,
        "seed": 7,
        "battery_percent": 15.0,
        "stick_battery_at": None,
        "commands": [(300, Action.TAKE_PHOTO), (3000, Action.TAKE_PHOTO)],
    },
    {
        "id": "normal",
        "name": "Normal orbit",
        "about": "Nothing goes wrong. Useful for seeing what healthy looks like.",
        "start_at": 1,
        "seed": 7,
        "battery_percent": 100.0,
        "stick_battery_at": None,
        "commands": [(900, Action.TAKE_PHOTO), (1800, Action.FIRE_THRUSTER)],
    },
]


def fly(plan: dict) -> dict:
    """Fly one mission and return everything the ground saw, ready to save."""
    mission = Mission(plan["seed"], plan["battery_percent"])
    ground = mission.ground
    commands = {}  # by command ID

    for second in range(ORBIT_SECONDS):
        if second == plan["stick_battery_at"]:
            mission.battery_a.stuck = True
        for send_at, action in plan["commands"]:
            if send_at == second:
                commands[ground.send(action)] = {
                    "action": action.name.lower(),
                    "sent": second,
                    "answered": None,
                    "result": None,
                }
        mission.tick()
        for command_id, reply in ground.replies.items():
            command = commands[command_id]
            if command["answered"] is None:
                command["answered"] = mission.world.time
                command["result"] = reply.result.name.lower()

    # One list per field is about a third the size of one object per report.
    reports = [asdict(report) for report in ground.telemetry]
    telemetry = {field: [report[field] for report in reports] for field in reports[0]}
    details = {key: plan[key] for key in ("id", "name", "about", "start_at")}
    return {
        **details,
        "duration": ORBIT_SECONDS,
        "commands": list(commands.values()),
        "telemetry": telemetry,
    }


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for plan in MISSIONS:
        path = OUTPUT / f"{plan['id']}.json"
        path.write_text(json.dumps(fly(plan), separators=(",", ":")))
        print(f"saved {path.name}")


if __name__ == "__main__":
    main()
