"""Flies one orbit and prints what the ground hears, one line of telemetry a minute.

Run it from the repo folder: PYTHONPATH=src python3 -m murphy.engine.orbit [seed]
Add --battery 15 to start low, or --stick-battery-at 1800 to break a sensor.
Add --send 600 photo to send a command at that second (photo, thruster or reboot).
Add --break 600 down drop to break the next packet on a link at that second.
"""

import argparse
from typing import Optional, Sequence

from murphy.engine.mission import Mission
from murphy.link.commands import Action
from murphy.link.memory import Fault, Kind
from murphy.link.telemetry import Telemetry
from murphy.sim.world import ORBIT_SECONDS

ACTIONS = {
    "photo": Action.TAKE_PHOTO,
    "thruster": Action.FIRE_THRUSTER,
    "reboot": Action.REBOOT,
}
FAULTS = {
    "drop": Fault(Kind.DROP),
    "delay": Fault(Kind.DELAY, 8),
    "duplicate": Fault(Kind.DUPLICATE, 8),
    "corrupt": Fault(Kind.CORRUPT, 40),
}


def fly_orbit(
    seed: int,
    battery_percent: float = 100.0,
    stick_battery_at: Optional[int] = None,
    commands: Sequence[tuple[int, Action]] = (),
    faults: Sequence[tuple[int, str, Fault]] = (),
    show: bool = False,
) -> Mission:
    """Fly one orbit and return the finished mission. Same inputs, same mission.

    stick_battery_at freezes battery sensor A at that many seconds in.
    commands are (second, action) pairs for the ground to send.
    faults are (second, "up" or "down", fault), each hitting the next packet sent.
    """
    mission = Mission(seed, battery_percent)
    ground = mission.ground
    links = {"up": mission.uplink, "down": mission.downlink}
    for second in range(ORBIT_SECONDS):
        if second == stick_battery_at:
            mission.battery_a.stuck = True
        for break_at, direction, fault in faults:
            if break_at == second:
                links[direction].break_next(fault)
        for send_at, action in commands:
            if send_at == second:
                ground.send(action)

        replies_before = set(ground.replies)
        mission.tick()

        if show:
            for command_id in sorted(set(ground.replies) - replies_before):
                _print_reply(mission, command_id)
            if mission.world.time % 60 == 0 and ground.telemetry:
                _print_report(ground.telemetry[-1])
    return mission


def _print_reply(mission: Mission, command_id: int) -> None:
    sent = mission.ground.sent[command_id]
    result = mission.ground.replies[command_id].result
    print(
        f"       {mission.world.time:4}s"
        f"  #{command_id} {sent.command.action.name.lower()}: {result.name.lower()}"
        f" (sent {sent.tries}x)"
    )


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
    parser.add_argument(
        "--break",
        dest="faults",
        nargs=3,
        action="append",
        default=[],
        metavar=("SECOND", "LINK", "FAULT"),
        help="up or down, then drop, delay, duplicate or corrupt (can be repeated)",
    )
    args = parser.parse_args()
    try:
        commands = [(int(second), ACTIONS[name]) for second, name in args.send]
    except (ValueError, KeyError):
        parser.error("--send needs a second and one of: " + ", ".join(ACTIONS))
    try:
        faults = [(int(second), link, FAULTS[name]) for second, link, name in args.faults]
        if any(link not in ("up", "down") for _, link, _ in faults):
            raise ValueError
    except (ValueError, KeyError):
        parser.error("--break needs a second, up or down, and one of: " + ", ".join(FAULTS))

    print(f"seed {args.seed}")
    print("  seq   time   batt A   batt B    solar   temp A   temp B  mode")
    mission = fly_orbit(
        args.seed, args.battery, args.stick_battery_at, commands, faults, show=True
    )
    body = mission.body
    print(f"photos taken: {body.photos_taken}, thruster burns: {body.thruster_burns}")


if __name__ == "__main__":
    main()
