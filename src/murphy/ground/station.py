"""The ground station: sends commands, and collects telemetry and replies."""

from murphy.link.commands import Action, Command, Reply
from murphy.link.memory import MemoryLink
from murphy.link.packets import decode, encode
from murphy.link.telemetry import Telemetry


class GroundStation:
    def __init__(self, uplink: MemoryLink, downlink: MemoryLink) -> None:
        self.telemetry: list[Telemetry] = []
        self.replies: dict[int, Reply] = {}  # by command ID
        self._uplink = uplink
        self._downlink = downlink
        self._next_command_id = 1

    def send(self, action: Action) -> int:
        """Send a command and return its ID. The reply shows up later in `replies`."""
        command = Command(self._next_command_id, action)
        self._next_command_id += 1
        self._uplink.send(encode(command))
        return command.id

    def tick(self) -> None:
        """Read everything the satellite has sent down."""
        for packet in self._downlink.receive():
            message = decode(packet)
            if isinstance(message, Telemetry):
                self.telemetry.append(message)
            elif isinstance(message, Reply):
                self.replies[message.command_id] = message
