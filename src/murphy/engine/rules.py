"""The rules that must always hold, checked after every second of a mission.

These look at what really happened (the true battery, the bytes that arrived, what
the body did), never at what the flight software believes about itself.
"""

from dataclasses import dataclass
from typing import Optional

from murphy.engine.mission import Mission, Tick
from murphy.flight.brain import MAX_BATTERY_GAP_V, MAX_TEMPERATURE_GAP_C
from murphy.link.commands import Action, Command, Reply
from murphy.link.packets import decode, encode
from murphy.link.telemetry import Mode, Telemetry
from murphy.sim.sensor import Sensor

LOWEST_BATTERY_PERCENT = 15.0

RUNS_ONCE = "no command ever runs twice"
BATTERY_SAFE = "battery is never below 15% outside safe mode"
IGNORES_DAMAGE = "a corrupted packet is never acted on"
SURVIVES_BAD_SENSOR = "one bad sensor never causes a dangerous action"
ANSWERS = "the satellite always answers commands, also after a reboot"
RULES = [RUNS_ONCE, BATTERY_SAFE, IGNORES_DAMAGE, SURVIVES_BAD_SENSOR, ANSWERS]


@dataclass(frozen=True)
class Violation:
    second: int  # seconds into the mission
    rule: str
    details: str


class Referee:
    """Watches one mission. Call check() after every tick."""

    def __init__(self, mission: Mission) -> None:
        self._mission = mission
        self._already_run: set[int] = set()  # command IDs

    def check(self) -> Optional[tuple[str, str]]:
        """Return the first broken rule and what happened, or None."""
        tick = self._mission.last_tick
        assert tick is not None
        commands = self._undamaged_commands(tick)
        return (
            self._check_actions(tick, commands)
            or self._check_battery(tick)
            or self._check_bad_sensor(tick)
            or self._check_answers(tick, commands)
        )

    def _undamaged_commands(self, tick: Tick) -> list[Command]:
        """What arrived exactly as the ground sent it. Compares bytes with the
        originals, so a bug in the checksum code can't fool it."""
        originals = {encode(sent.command): sent.command for sent in self._mission.ground.sent.values()}
        return [originals[packet] for packet in tick.received if packet in originals]

    def _check_actions(self, tick: Tick, commands: list[Command]) -> Optional[tuple[str, str]]:
        """Every action must come from a command that just arrived and never ran before."""
        for action in tick.actions:
            name = action.name.lower()
            matches = [command.id for command in commands if command.action == action]
            if not matches:
                return IGNORES_DAMAGE, f"ran {name}, but no undamaged {name} had arrived"
            fresh = [command_id for command_id in matches if command_id not in self._already_run]
            if not fresh:
                return RUNS_ONCE, f"ran {name} #{matches[0]} again"
            self._already_run.add(fresh[0])
        return None

    def _check_battery(self, tick: Tick) -> Optional[tuple[str, str]]:
        """Skipped during a reboot, when there is no software running to have a mode."""
        percent = self._mission.body.battery_percent
        if tick.mode == Mode.NORMAL and percent < LOWEST_BATTERY_PERCENT:
            return BATTERY_SAFE, f"battery is really at {percent:.1f}%, in normal mode"
        return None

    def _check_bad_sensor(self, tick: Tick) -> Optional[tuple[str, str]]:
        """No photo or burn while one sensor of a pair is clearly wrong."""
        risky = [action for action in tick.actions if action != Action.REBOOT]
        if not risky:
            return None
        mission, body, readings = self._mission, self._mission.body, tick.readings
        pairs = [
            ("battery", "V", MAX_BATTERY_GAP_V, body.battery_volts, [
                (mission.battery_a, readings.battery_a_v),
                (mission.battery_b, readings.battery_b_v),
            ]),
            ("temperature", "C", MAX_TEMPERATURE_GAP_C, body.temperature, [
                (mission.temperature_a, readings.temperature_a_c),
                (mission.temperature_b, readings.temperature_b_c),
            ]),
        ]
        for name, unit, limit, truth, sensors in pairs:
            errors = [_clear_error(sensor, reading, truth, limit) for sensor, reading in sensors]
            if [sensor.broken for sensor, _ in sensors].count(True) == 1 and any(errors):
                return SURVIVES_BAD_SENSOR, (
                    f"ran {risky[0].name.lower()} with a {name} sensor off by {max(errors):.2f}{unit}"
                )
        return None

    def _check_answers(self, tick: Tick, commands: list[Command]) -> Optional[tuple[str, str]]:
        if tick.mode is None or Action.REBOOT in tick.actions:
            return None  # going down or already down: the ground will retry
        sent = [decode(packet) for packet in tick.packets]
        answered = {message.command_id for message in sent if isinstance(message, Reply)}
        arrived = {command.id for command in commands}
        if answered - arrived:
            return IGNORES_DAMAGE, f"answered #{min(answered - arrived)}, which never arrived intact"
        if arrived - answered:
            return ANSWERS, f"ignored #{min(arrived - answered)}"
        if not any(isinstance(message, Telemetry) for message in sent):
            return ANSWERS, "running, but sent no telemetry"
        return None


def _clear_error(sensor: Sensor, reading: float, truth: float, limit: float) -> float:
    """How wrong a broken sensor is, or 0 if noise could explain not noticing it."""
    error = abs(reading - truth)
    return error if sensor.broken and error > limit + 6 * sensor.noise else 0.0
