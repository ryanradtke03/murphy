"""Joins every part together and runs the clock, one second at a time."""

import random
from dataclasses import dataclass, field
from typing import Optional

from murphy.flight.brain import Brain, Readings
from murphy.ground.station import GroundStation
from murphy.link.commands import Action, Result
from murphy.link.memory import MemoryLink
from murphy.link.telemetry import Mode
from murphy.sim.body import Body
from murphy.sim.sensor import Sensor
from murphy.sim.world import World

REBOOT_SECONDS = 10  # the satellite is silent and deaf for this long


@dataclass
class Tick:
    """What really happened on the satellite in one second, for Murphy to check."""

    readings: Readings
    received: list[bytes]
    mode: Optional[Mode] = None  # None while rebooting, when no software is running
    packets: list[bytes] = field(default_factory=list)  # sent down
    actions: list[Action] = field(default_factory=list)  # carried out by the body


class Mission:
    """The same seed always gives the same mission."""

    def __init__(
        self, seed: int, battery_percent: float = 100.0, start_time: int = 0
    ) -> None:
        rng = random.Random(seed)
        self.world = World()
        self.world.tick(start_time)  # so a mission can begin anywhere in the orbit
        self.body = Body(battery_percent=battery_percent)
        self.battery_a = Sensor(noise=0.01, rng=rng)  # volts
        self.battery_b = Sensor(noise=0.01, rng=rng)
        self.temperature_a = Sensor(noise=0.3, rng=rng)  # degrees C
        self.temperature_b = Sensor(noise=0.3, rng=rng)
        self.solar = Sensor(noise=0.05, rng=rng)  # watts
        self.saved_answers: dict[int, Result] = {}  # storage that survives a reboot
        self.brain = Brain(self.saved_answers)
        self.uplink = MemoryLink()
        self.downlink = MemoryLink()
        self.ground = GroundStation(self.uplink, self.downlink, start_time)
        self.last_tick: Optional[Tick] = None
        self._reboot_seconds_left = 0
        self._cut_power = False

    def tick(self) -> None:
        """Move everything forward by one second."""
        self.body.tick(1, self.world.in_sun)
        self.world.tick(1)
        self.uplink.tick(1)
        self.downlink.tick(1)
        self._tick_satellite()
        self.ground.tick(self.world.time)

    def reboot(self) -> None:
        """Restart the flight software. The body carries on as it was."""
        self.brain = Brain(self.saved_answers)
        self._reboot_seconds_left = REBOOT_SECONDS

    def cut_power_during_next_command(self) -> None:
        """Reboot at the worst moment: the command is saved, but hasn't run yet."""
        self._cut_power = True

    def _tick_satellite(self) -> None:
        readings = self._read_sensors()
        received = self.uplink.receive()
        tick = self.last_tick = Tick(readings, received)
        if self._reboot_seconds_left > 0:
            self._reboot_seconds_left -= 1
            return  # nobody is listening, so whatever just arrived is lost

        output = self.brain.tick(self.world.time, readings, received)
        if self._cut_power and output.actions:
            self._cut_power = False
            self.reboot()
            return
        tick.mode = self.brain.mode
        tick.packets = output.packets
        for packet in output.packets:
            self.downlink.send(packet)
        for action in output.actions:
            self._carry_out(action)
            tick.actions.append(action)

    def _carry_out(self, action: Action) -> None:
        if action == Action.TAKE_PHOTO:
            self.body.take_photo()
        elif action == Action.FIRE_THRUSTER:
            self.body.fire_thruster()
        elif action == Action.REBOOT:
            self.reboot()

    def _read_sensors(self) -> Readings:
        return Readings(
            battery_a_v=self.battery_a.read(self.body.battery_volts),
            battery_b_v=self.battery_b.read(self.body.battery_volts),
            temperature_a_c=self.temperature_a.read(self.body.temperature),
            temperature_b_c=self.temperature_b.read(self.body.temperature),
            solar_w=self.solar.read(self.body.solar_power_w),
        )
