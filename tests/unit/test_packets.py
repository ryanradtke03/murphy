import random

import pytest

from murphy.link.commands import Action, Command, Reply, Result
from murphy.link.packets import decode, encode
from murphy.link.telemetry import Mode, Telemetry

MESSAGES = [
    Telemetry(
        sequence=70_000,
        time=5400,
        battery_a_mv=8123,
        battery_b_mv=8119,
        solar_mw=9012,
        temperature_a_centi_c=-1234,
        temperature_b_centi_c=-1250,
        mode=Mode.SAFE,
    ),
    Command(id=42, action=Action.FIRE_THRUSTER),
    Reply(command_id=42, result=Result.REFUSED),
]


@pytest.mark.parametrize("message", MESSAGES)
def test_values_survive_encode_then_decode(message):
    assert decode(encode(message)) == message


def test_packet_sizes_match_the_docs():
    assert [len(encode(message)) for message in MESSAGES] == [26, 12, 12]


@pytest.mark.parametrize("message", MESSAGES)
def test_flipping_any_bit_gets_the_packet_rejected(message):
    packet = encode(message)

    for bit in range(len(packet) * 8):
        damaged = bytearray(packet)
        damaged[bit // 8] ^= 1 << (bit % 8)
        assert decode(bytes(damaged)) is None


def test_random_junk_is_rejected_without_crashing():
    rng = random.Random(1)

    for size in range(40):
        assert decode(rng.randbytes(size)) is None
