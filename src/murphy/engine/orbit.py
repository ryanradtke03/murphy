"""Flies one orbit and prints what the ground hears, one line of telemetry a minute.

Run it from the repo folder: PYTHONPATH=src python3 -m murphy.engine.orbit [seed]
Add --battery 15 to start low, or --stick-battery-at 1800 to break a sensor.
Add --send 600 photo to send a command at that second (photo, thruster or reboot).
"""

import argparse
from typing import Optional, Sequence

from murphy.engine.mission import Mission
from murphy.link.commands import Action
from murphy.link.telemetry import Telemetry
from murphy.sim.world import ORBIT_SECONDS

ACTIONS = {
    "photo": Action.TAKE_PHOTO,
    "thruster": Action.FIRE_THRUSTER,
    "reboot": Action.REBOOT,
}


def fly_orbit(
    seed: int,
    battery_percent: float = 100.0,
    stick_battery_at: Optional[int] = None,
    commands: Sequence[tuple[int, Action]] = (),
    show: bool = False,
) -> Mission:
    """Fly one orbit and return the finished mission. Same inputs, same mission.

    stick_battery_at freezes battery sensor A at that many seconds in.
    commands are (second, action) pairs for the ground to send.
    """
    mission = Mission(seed, battery_percent)
    ground = mission.ground
    names = {}  # command ID to action name, for printing
    for second in range(ORBIT_SECONDS):
        if second == stick_battery_at:
            mission.battery_a.stuck = True
        for send_at, action in commands:
            if send_at == second:
                names[ground.send(action)] = action.name.lower()

        replies_before = set(ground.replies)
        mission.tick()

        if show:
            for command_id in sorted(set(ground.replies) - replies_before):
                result = ground.replies[command_id].result.name.lower()
                print(f"       {mission.world.time:4}s  #{command_id} {names[command_id]}: {result}")
            if mission.world.time % 60 == 0 and ground.telemetry:
                _print_report(ground.telemetry[-1])
    return mission


def _print_report(report: Telemetry) -> None:
    print(
        f"{report.sequence:5}  {report.time:4}s"
        f"  {report.battery_a_mv / 1000:6.3f}V"
        f"  {report.battery_b_mv / 1000:6.3f}V"
        f"  {report.solar_mw / 1000:6.3f}W"
        f"  {report.temperature_a_centi_c / 100:6.2f}C"
        f"  {report.temperature_b_centi_c / 100:6.2f}C"
        f"  {report.mode.name.lower()}"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Fly one orbit and print its telemetry.")
    parser.add_argument("seed", type=int, nargs="?", default=1)
    parser.add_argument("--battery", type=float, default=100.0, help="starting percent")
    parser.add_argument(
        "--stick-battery-at", type=int, help="freeze battery sensor A at this second"
    )
    parser.add_argument(
        "--send",
        nargs=2,
        action="append",
        default=[],
        metavar=("SECOND", "COMMAND"),
        help="send photo, thruster or reboot at this second (can be repeated)",
    )
    args = parser.parse_args()
    try:
        commands = [(int(second), ACTIONS[name]) for second, name in args.send]
    except (ValueError, KeyError):
        parser.error("--send needs a second and one of: " + ", ".join(ACTIONS))

    print(f"seed {args.seed}")
    print("  seq   time   batt A   batt B    solar   temp A   temp B  mode")
    fly_orbit(args.seed, args.battery, args.stick_battery_at, commands, show=True)


if __name__ == "__main__":
    main()
