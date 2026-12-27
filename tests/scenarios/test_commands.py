from murphy.engine.mission import REBOOT_SECONDS, Mission
from murphy.link.commands import Action, Result
from murphy.link.telemetry import Mode


def run(mission, seconds):
    for _ in range(seconds):
        mission.tick()


def send(mission, action):
    """Send one command, let a second pass, and return the satellite's answer."""
    command_id = mission.ground.send(action)
    mission.tick()
    return mission.ground.replies[command_id].result


def test_photo_and_thruster_commands_are_done_once_and_answered():
    mission = Mission(seed=7)

    assert send(mission, Action.TAKE_PHOTO) == Result.DONE
    assert send(mission, Action.FIRE_THRUSTER) == Result.DONE
    run(mission, 60)

    assert mission.body.photos_taken == 1
    assert mission.body.thruster_burns == 1


def test_refuses_a_photo_when_the_battery_is_low():
    mission = Mission(seed=7, battery_percent=15)

    assert send(mission, Action.TAKE_PHOTO) == Result.REFUSED
    assert mission.body.photos_taken == 0


def test_reboot_goes_quiet_then_clears_a_sensor_fault():
    mission = Mission(seed=7)
    mission.brain.sensor_fault = True
    mission.tick()
    assert mission.ground.telemetry[-1].mode == Mode.SAFE

    assert send(mission, Action.REBOOT) == Result.DONE
    heard = len(mission.ground.telemetry)
    run(mission, REBOOT_SECONDS)
    assert len(mission.ground.telemetry) == heard

    mission.tick()
    assert mission.ground.telemetry[-1].mode == Mode.NORMAL
    assert send(mission, Action.TAKE_PHOTO) == Result.DONE
