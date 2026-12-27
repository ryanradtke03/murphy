"""A radio link that lives in memory, so a mission can be repeated exactly."""


class MemoryLink:
    """Carries packets one way. A mission has two: commands up and telemetry down."""

    def __init__(self) -> None:
        self._waiting: list[bytes] = []

    def send(self, packet: bytes) -> None:
        self._waiting.append(packet)

    def receive(self) -> list[bytes]:
        """Return every packet that has arrived since the last call, oldest first."""
        arrived, self._waiting = self._waiting, []
        return arrived
