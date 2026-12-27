"""The flight software: reads the sensors, picks a mode and obeys commands.

It never sees the true battery level or temperature, only what the sensors say.
It never changes the body either, only asks for actions.
"""

from dataclasses import dataclass, field
from typing import Optional, Sequence

from murphy.link.commands import Action, Command, Reply, Result
from murphy.link.packets import decode, encode
from murphy.link.telemetry import Mode, Telemetry

# What the flight software believes about its battery.
BATTERY_EMPTY_V = 6.0
BATTERY_FULL_V = 8.4

ENTER_SAFE_PERCENT = 20.0
# Higher than the enter level, so noise around 20% can't flip the mode back and forth.
LEAVE_SAFE_PERCENT = 30.0

# How far apart a pair of sensors can be. Normal noise stays well inside these.
MAX_BATTERY_GAP_V = 0.1  # about 4% of charge
MAX_TEMPERATURE_GAP_C = 3.0

# Real readings always wobble a little. If both battery sensors repeat themselves
# exactly for this many seconds, they are frozen, even though they still agree.
FROZEN_SECONDS = 10

# The lowest and highest numbers the telemetry packet has room for.
UINT16 = (0, 65_535)
INT16 = (-32_768, 32_767)


@dataclass(frozen=True)
class Readings:
    """Everything the sensors told the brain this tick."""

    battery_a_v: float
    battery_b_v: float
    temperature_a_c: float
    temperature_b_c: float
    solar_w: float


@dataclass(frozen=True)
class Output:
    """Everything the brain wants done after one tick."""

    actions: list[Action]  # for the body to carry out
    packets: list[bytes]  # for the radio to send down


@dataclass
class Storage:
    """The little that survives a reboot."""

    # The answer to give if a command shows up again after a reboot.
    answers: dict[int, Result] = field(default_factory=dict)
    # Where the battery sensors froze, in volts, so a reboot can't make us trust them.
    frozen_batteries: Optional[tuple[float, float]] = None


class Brain:
    """A reboot is a new Brain: anything held in here is forgotten, except Storage."""

    def __init__(self, storage: Storage) -> None:
        self.mode = Mode.NORMAL
        self.sensor_fault = False  # once True, stays True until a reboot
        self._sequence = 0
        self._storage = storage
        self._saved_answers = storage.answers
        self._last_batteries: Optional[tuple[float, float]] = None
        self._seconds_unchanged = 0
        self._answers: dict[int, Result] = {}  # given since the last reboot

    def tick(self, time: int, readings: Readings, received: Sequence[bytes] = ()) -> Output:
        """Take one set of readings and any radio packets, and decide what to do."""
        self._update_mode(readings)

        actions: list[Action] = []
        packets: list[bytes] = []
        for packet in received:
            command = decode(packet)
            if not isinstance(command, Command):
                continue  # damaged, or not a command: never act on it
            answer = self._answer_if_seen(command.id)
            if answer is None:
                answer = self._decide(command)
                if answer == Result.DONE:
                    actions.append(command.action)
            packets.append(encode(Reply(command.id, answer)))
            if Action.REBOOT in actions:
                break  # going down now, so anything after this is lost

        packets.append(encode(self._report(time, readings)))
        return Output(actions, packets)

    def _answer_if_seen(self, command_id: int) -> Optional[Result]:
        """The answer for a repeat, or None if this command is new."""
        if command_id in self._answers:
            return self._answers[command_id]
        return self._saved_answers.get(command_id)

    def _decide(self, command: Command) -> Result:
        """Settle a new command, and save its ID before anything is run.

        A reboot between saving and running means it never runs. The other order
        could run it twice, and a second thruster burn can't be undone.
        """
        answer = self._check(command.action)
        self._saved_answers[command.id] = (
            Result.MAYBE_DONE if answer == Result.DONE else answer
        )
        self._answers[command.id] = answer
        return answer

    def _check(self, action: Action) -> Result:
        """Safe mode only allows a reboot, which is also the way out of a sensor fault."""
        if self.mode == Mode.SAFE and action != Action.REBOOT:
            return Result.REFUSED
        return Result.DONE

    def _report(self, time: int, readings: Readings) -> Telemetry:
        report = Telemetry(
            sequence=self._sequence,
            time=time,
            battery_a_mv=_fit(readings.battery_a_v * 1000, UINT16),
            battery_b_mv=_fit(readings.battery_b_v * 1000, UINT16),
            solar_mw=_fit(readings.solar_w * 1000, UINT16),
            temperature_a_centi_c=_fit(readings.temperature_a_c * 100, INT16),
            temperature_b_centi_c=_fit(readings.temperature_b_c * 100, INT16),
            mode=self.mode,
        )
        self._sequence += 1
        return report

    def _update_mode(self, readings: Readings) -> None:
        # Trust the lower battery sensor: being too careful is the safe mistake.
        battery_v = min(readings.battery_a_v, readings.battery_b_v)
        if self._sensors_disagree(readings) or self._batteries_frozen(readings):
            self.sensor_fault = True
        self.mode = self._choose_mode(_battery_percent(battery_v))

    def _choose_mode(self, battery_percent: float) -> Mode:
        if self.sensor_fault or battery_percent < ENTER_SAFE_PERCENT:
            return Mode.SAFE
        if battery_percent > LEAVE_SAFE_PERCENT:
            return Mode.NORMAL
        return self.mode  # between the two levels, stay as we are

    def _batteries_frozen(self, readings: Readings) -> bool:
        """True if both battery sensors have stopped moving.

        One frozen sensor is left to _sensors_disagree, because the other still works.
        """
        batteries = (readings.battery_a_v, readings.battery_b_v)
        if batteries == self._storage.frozen_batteries:
            return True  # still stuck where they were before the reboot
        unchanged = batteries == self._last_batteries
        self._seconds_unchanged = self._seconds_unchanged + 1 if unchanged else 0
        self._last_batteries = batteries
        if self._seconds_unchanged < FROZEN_SECONDS:
            return False
        self._storage.frozen_batteries = batteries
        return True

    @staticmethod
    def _sensors_disagree(readings: Readings) -> bool:
        battery_gap = abs(readings.battery_a_v - readings.battery_b_v)
        temperature_gap = abs(readings.temperature_a_c - readings.temperature_b_c)
        return battery_gap > MAX_BATTERY_GAP_V or temperature_gap > MAX_TEMPERATURE_GAP_C


def _battery_percent(volts: float) -> float:
    return 100 * (volts - BATTERY_EMPTY_V) / (BATTERY_FULL_V - BATTERY_EMPTY_V)


def _fit(value: float, limits: tuple[int, int]) -> int:
    """Round to a whole number the packet can hold. A broken sensor can read anything."""
    lowest, highest = limits
    return min(max(round(value), lowest), highest)
