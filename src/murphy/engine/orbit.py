"""Flies one normal orbit and prints its telemetry, one line a minute.

Run it from the repo folder: PYTHONPATH=src python3 -m murphy.engine.orbit [seed]
"""

import random
import sys

from murphy.link.telemetry import Mode, Telemetry
from murphy.sim.body import Body
from murphy.sim.sensor import Sensor
from murphy.sim.world import ORBIT_SECONDS, World


def fly_orbit(seed: int) -> list[Telemetry]:
    """Return one telemetry report per second. Same seed, same reports."""
    rng = random.Random(seed)
    world = World()
    body = Body()
    battery_sensor = Sensor(noise=0.01, rng=rng)  # volts
    solar_sensor = Sensor(noise=0.05, rng=rng)  # watts
    temperature_sensor = Sensor(noise=0.3, rng=rng)  # degrees C

    reports = []
    for sequence in range(ORBIT_SECONDS):
        body.tick(1, world.in_sun)
        world.tick(1)

        battery = battery_sensor.read(body.battery_volts)
        solar = solar_sensor.read(body.solar_power_w)
        temperature = temperature_sensor.read(body.temperature)
        reports.append(
            Telemetry(
                sequence=sequence,
                time=world.time,
                battery_mv=round(battery * 1000),
                # In shadow, noise can dip below zero, which the packet can't hold.
                solar_mw=max(0, round(solar * 1000)),
                temperature_centi_c=round(temperature * 100),
                mode=Mode.NORMAL,  # the brain decides this from step 3 on
            )
        )
    return reports


def main() -> None:
    seed = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    print(f"seed {seed}")
    print("  seq   time  battery    solar     temp  mode")
    for report in fly_orbit(seed)[59::60]:
        print(
            f"{report.sequence:5}  {report.time:4}s"
            f"  {report.battery_mv / 1000:6.3f}V"
            f"  {report.solar_mw / 1000:6.3f}W"
            f"  {report.temperature_centi_c / 100:6.2f}C"
            f"  {report.mode.name.lower()}"
        )


if __name__ == "__main__":
    main()
