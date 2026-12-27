"""Turns messages into raw bytes and back. Nothing else in the project deals with bytes.

Every packet is: satellite ID, packet type, the message's own fields, checksum.
The layouts are described in docs/telemetry-format.md.
"""

import struct
import zlib
from typing import Optional, Union

from murphy.link.commands import Action, Command, Reply, Result
from murphy.link.telemetry import Mode, Telemetry

Message = Union[Telemetry, Command, Reply]

SATELLITE_ID = 0x4D55  # "MU"

TELEMETRY = 1
COMMAND = 2
REPLY = 3

# ">" is big-endian. B, H and I are 1, 2 and 4 byte whole numbers, and h can be negative.
_HEADER = struct.Struct(">HB")
_CHECKSUM = struct.Struct(">I")
_BODIES = {
    TELEMETRY: struct.Struct(">IIHHHhhB"),
    COMMAND: struct.Struct(">IB"),
    REPLY: struct.Struct(">IB"),
}


def encode(message: Message) -> bytes:
    if isinstance(message, Telemetry):
        return _pack(
            TELEMETRY,
            message.sequence,
            message.time,
            message.battery_a_mv,
            message.battery_b_mv,
            message.solar_mw,
            message.temperature_a_centi_c,
            message.temperature_b_centi_c,
            message.mode,
        )
    if isinstance(message, Command):
        return _pack(COMMAND, message.id, message.action)
    return _pack(REPLY, message.command_id, message.result)


def decode(packet: bytes) -> Optional[Message]:
    """Return the message, or None if the packet is damaged or not one of ours."""
    data, checksum = packet[: -_CHECKSUM.size], packet[-_CHECKSUM.size :]
    if len(data) < _HEADER.size or _CHECKSUM.pack(zlib.crc32(data)) != checksum:
        return None

    satellite_id, packet_type = _HEADER.unpack_from(data)
    layout = _BODIES.get(packet_type)
    body = data[_HEADER.size :]
    if satellite_id != SATELLITE_ID or layout is None or len(body) != layout.size:
        return None

    fields = layout.unpack(body)
    try:
        if packet_type == TELEMETRY:
            return Telemetry(*fields[:-1], mode=Mode(fields[-1]))
        if packet_type == COMMAND:
            return Command(fields[0], Action(fields[1]))
        return Reply(fields[0], Result(fields[1]))
    except ValueError:  # a mode, action or result number that doesn't exist
        return None


def _pack(packet_type: int, *fields: int) -> bytes:
    data = _HEADER.pack(SATELLITE_ID, packet_type) + _BODIES[packet_type].pack(*fields)
    return data + _CHECKSUM.pack(zlib.crc32(data))
