"""Flies one orbit with the brain in charge and prints telemetry, one line a minute.

Run it from the repo folder: PYTHONPATH=src python3 -m murphy.engine.orbit [seed]
Add --battery 15 to start low, or --stick-battery-at 1800 to break a sensor.
"""

import argparse
import random
from typing import Optional

from murphy.flight.brain import Brain, Readings
from murphy.link.telemetry import Telemetry
from murphy.sim.body import Body
from murphy.sim.sensor import Sensor
from murphy.sim.world import ORBIT_SECONDS, World


def fly_orbit(
    seed: int,
    battery_percent: float = 100.0,
    stick_battery_at: Optional[int] = None,
) -> list[Telemetry]:
    """Return one telemetry report per second. Same inputs, same reports.

    stick_battery_at freezes battery sensor A at that many seconds in.
    """
    rng = random.Random(seed)
    world = World()
    body = Body(battery_percent=battery_percent)
    brain = Brain()
    battery_a = Sensor(noise=0.01, rng=rng)  # volts
    battery_b = Sensor(noise=0.01, rng=rng)
    temperature_a = Sensor(noise=0.3, rng=rng)  # degrees C
    temperature_b = Sensor(noise=0.3, rng=rng)
    solar = Sensor(noise=0.05, rng=rng)  # watts

    reports = []
    for _ in range(ORBIT_SECONDS):
        if world.time == stick_battery_at:
            battery_a.stuck = True
        body.tick(1, world.in_sun)
        world.tick(1)

        readings = Readings(
            battery_a_v=battery_a.read(body.battery_volts),
            battery_b_v=battery_b.read(body.battery_volts),
            temperature_a_c=temperature_a.read(body.temperature),
            temperature_b_c=temperature_b.read(body.temperature),
            solar_w=solar.read(body.solar_power_w),
        )
        reports.append(brain.tick(world.time, readings))
    return reports


def main() -> None:
    parser = argparse.ArgumentParser(description="Fly one orbit and print its telemetry.")
    parser.add_argument("seed", type=int, nargs="?", default=1)
    parser.add_argument("--battery", type=float, default=100.0, help="starting percent")
    parser.add_argument(
        "--stick-battery-at", type=int, help="freeze battery sensor A at this second"
    )
    args = parser.parse_args()

    print(f"seed {args.seed}")
    print("  seq   time  battery    solar     temp  mode")
    for report in fly_orbit(args.seed, args.battery, args.stick_battery_at)[59::60]:
        print(
            f"{report.sequence:5}  {report.time:4}s"
            f"  {report.battery_mv / 1000:6.3f}V"
            f"  {report.solar_mw / 1000:6.3f}W"
            f"  {report.temperature_centi_c / 100:6.2f}C"
            f"  {report.mode.name.lower()}"
        )


if __name__ == "__main__":
    main()
