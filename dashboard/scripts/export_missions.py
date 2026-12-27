"""Fly a few missions in the simulator and save their telemetry for the dashboard.

Run it from the dashboard folder: npm run missions
"""

import json
from pathlib import Path

from murphy.engine.plan import Plan, Send, StickSensor
from murphy.link.commands import Action
from record import record

OUTPUT = Path(__file__).parent.parent / "public" / "missions"

# "start_at" is the second the dashboard opens on, a little before things get interesting.
MISSIONS = [
    {
        "id": "stuck-sensor",
        "name": "Stuck battery sensor",
        "start_at": 3300,
        "plan": Plan(7, 100.0, 0, (
            (600, Send(Action.TAKE_PHOTO)),
            (1800, StickSensor("battery_a")),
            (4200, Send(Action.TAKE_PHOTO)),
            (4500, Send(Action.REBOOT)),
        )),
    },
    {
        "id": "low-battery",
        "name": "Low battery start",
        "start_at": 1,
        "plan": Plan(7, 15.0, 0, (
            (300, Send(Action.TAKE_PHOTO)),
            (3000, Send(Action.TAKE_PHOTO)),
        )),
    },
    {
        "id": "normal",
        "name": "Nothing goes wrong",
        "start_at": 1,
        "plan": Plan(7, 100.0, 0, (
            (900, Send(Action.TAKE_PHOTO)),
            (1800, Send(Action.FIRE_THRUSTER)),
        )),
    },
]


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for mission in MISSIONS:
        details = {key: mission[key] for key in ("id", "name", "start_at")}
        path = OUTPUT / f"{mission['id']}.json"
        path.write_text(json.dumps({**details, **record(mission["plan"])}, separators=(",", ":")))
        print(f"saved {path.name}")


if __name__ == "__main__":
    main()
