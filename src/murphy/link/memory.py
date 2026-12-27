"""A radio link that lives in memory, so a mission can be repeated exactly.

It can also be broken on purpose, one packet at a time.
"""

from collections import deque
from dataclasses import dataclass
from enum import Enum


class Kind(Enum):
    DROP = "drop"  # never arrives
    DELAY = "delay"  # arrives `amount` seconds late
    DUPLICATE = "duplicate"  # arrives, then arrives again `amount` seconds later
    CORRUPT = "corrupt"  # arrives with bit number `amount` flipped


@dataclass(frozen=True)
class Fault:
    kind: Kind
    amount: int = 0


class MemoryLink:
    """Carries packets one way. A mission has two: commands up and telemetry down."""

    def __init__(self) -> None:
        self._time = 0
        self._in_flight: list[tuple[int, bytes]] = []  # (arrival time, packet)
        self._faults: deque[Fault] = deque()

    def break_next(self, fault: Fault) -> None:
        """Do this to the next packet sent. Call it again to break the one after."""
        self._faults.append(fault)

    def tick(self, seconds: int) -> None:
        """Move time forward, which is what lets late packets arrive."""
        self._time += seconds

    def send(self, packet: bytes) -> None:
        fault = self._faults.popleft() if self._faults else None
        if fault is None:
            self._arrive(packet)
        elif fault.kind == Kind.DELAY:
            self._arrive(packet, late=fault.amount)
        elif fault.kind == Kind.DUPLICATE:
            self._arrive(packet)
            self._arrive(packet, late=fault.amount)
        elif fault.kind == Kind.CORRUPT:
            self._arrive(_flip_bit(packet, fault.amount))
        # A dropped packet simply never arrives.

    def receive(self) -> list[bytes]:
        """Return every packet that has arrived since the last call."""
        arrived = [packet for due, packet in self._in_flight if due <= self._time]
        self._in_flight = [item for item in self._in_flight if item[0] > self._time]
        return arrived

    def _arrive(self, packet: bytes, late: int = 0) -> None:
        self._in_flight.append((self._time + late, packet))


def _flip_bit(packet: bytes, bit: int) -> bytes:
    damaged = bytearray(packet)
    bit %= len(packet) * 8  # any number is fine, whatever the packet's size
    damaged[bit // 8] ^= 1 << (bit % 8)
    return bytes(damaged)
