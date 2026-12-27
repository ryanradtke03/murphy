"""The ground station: sends and retries commands, and collects what comes back."""

from dataclasses import dataclass

from murphy.link.commands import Action, Command, Reply, Result
from murphy.link.memory import MemoryLink
from murphy.link.packets import decode, encode
from murphy.link.telemetry import Telemetry

RETRY_SECONDS = 5
# Enough to keep trying for much longer than a reboot takes.
MAX_TRIES = 10


@dataclass
class SentCommand:
    command: Command
    last_sent: int  # seconds
    tries: int = 1


class GroundStation:
    def __init__(self, uplink: MemoryLink, downlink: MemoryLink, time: int = 0) -> None:
        self.telemetry: list[Telemetry] = []
        self.sent: dict[int, SentCommand] = {}  # by command ID
        self.replies: dict[int, Reply] = {}  # by command ID
        self._uplink = uplink
        self._downlink = downlink
        self._time = time

    def send(self, action: Action) -> int:
        """Send a command and return its ID. The reply shows up later in `replies`."""
        command = Command(len(self.sent) + 1, action)
        self.sent[command.id] = SentCommand(command, last_sent=self._time)
        self._uplink.send(encode(command))
        return command.id

    def tick(self, time: int) -> None:
        """Read everything that came down, then retry commands with no answer."""
        self._time = time
        for packet in self._downlink.receive():
            message = decode(packet)
            if isinstance(message, Telemetry):
                self.telemetry.append(message)
            elif isinstance(message, Reply):
                self._store_reply(message)
        self._retry()

    def _store_reply(self, reply: Reply) -> None:
        """Keep the first definite answer. Only a "maybe" can be replaced."""
        known = self.replies.get(reply.command_id)
        if known is None or known.result == Result.MAYBE_DONE:
            self.replies[reply.command_id] = reply

    def _retry(self) -> None:
        for command_id, sent in self.sent.items():
            waited = self._time - sent.last_sent
            if command_id in self.replies or waited < RETRY_SECONDS or sent.tries >= MAX_TRIES:
                continue
            # The same ID again, so the satellite can tell it's a repeat.
            self._uplink.send(encode(sent.command))
            sent.last_sent = self._time
            sent.tries += 1
