import random

from murphy.sim.sensor import Sensor


def test_readings_are_noisy_but_close():
    sensor = Sensor(noise=0.1, rng=random.Random(1))

    readings = [sensor.read(20.0) for _ in range(100)]

    assert len(set(readings)) > 1
    assert all(19 < reading < 21 for reading in readings)


def test_stuck_sensor_repeats_its_last_reading_until_freed():
    sensor = Sensor(noise=0.1, rng=random.Random(1))
    last_good = sensor.read(20.0)

    sensor.stuck = True
    assert sensor.read(50.0) == last_good

    sensor.stuck = False
    assert sensor.read(50.0) > 49
