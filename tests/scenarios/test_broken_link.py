import pytest

from murphy.engine.mission import Mission
from murphy.ground.station import MAX_TRIES
from murphy.link.commands import Action, Result
from murphy.link.memory import Fault, Kind

FAULTS = [
    Fault(Kind.DROP),
    Fault(Kind.DELAY, 12),  # long enough for the ground to retry first
    Fault(Kind.DUPLICATE, 3),
    Fault(Kind.CORRUPT, 40),
]


def fire(mission, seconds=60):
    """Send one thruster command, let time pass, and return the ground's answer."""
    command_id = mission.ground.send(Action.FIRE_THRUSTER)
    for _ in range(seconds):
        mission.tick()
    reply = mission.ground.replies.get(command_id)
    return reply and reply.result


@pytest.mark.parametrize("link", ["uplink", "downlink"])
@pytest.mark.parametrize("fault", FAULTS, ids=lambda fault: fault.kind.value)
def test_one_broken_packet_still_means_exactly_one_burn(link, fault):
    mission = Mission(seed=7)
    getattr(mission, link).break_next(fault)

    assert fire(mission) == Result.DONE
    assert mission.body.thruster_burns == 1


def test_lost_reply_then_a_reboot_does_not_fire_twice():
    mission = Mission(seed=7)
    mission.downlink.break_next(Fault(Kind.DROP))
    command_id = mission.ground.send(Action.FIRE_THRUSTER)
    mission.tick()
    mission.reboot()

    for _ in range(60):
        mission.tick()

    assert mission.body.thruster_burns == 1
    assert mission.ground.replies[command_id].result == Result.MAYBE_DONE


def test_power_cut_before_the_burn_means_it_never_fires():
    mission = Mission(seed=7)
    mission.cut_power_during_next_command()

    assert fire(mission) == Result.MAYBE_DONE
    assert mission.body.thruster_burns == 0

    assert fire(mission) == Result.DONE  # a new command works as normal
    assert mission.body.thruster_burns == 1


def test_late_copy_of_a_refused_command_does_not_run_after_a_reboot():
    mission = Mission(seed=7)
    mission.brain.sensor_fault = True
    mission.uplink.break_next(Fault(Kind.DUPLICATE, 30))

    assert fire(mission, seconds=5) == Result.REFUSED
    mission.reboot()  # clears the fault, so a new command would be allowed
    for _ in range(60):
        mission.tick()

    assert mission.body.thruster_burns == 0


def test_ground_gives_up_when_nothing_gets_through():
    mission = Mission(seed=7)
    for _ in range(100):
        mission.uplink.break_next(Fault(Kind.DROP))

    assert fire(mission, seconds=200) is None
    assert mission.ground.sent[1].tries == MAX_TRIES
