"""Sensors read the body, and they can be noisy or stuck."""

import random


class Sensor:
    """Turns a true value into a reading that is close, but not exact."""

    def __init__(self, noise: float, rng: random.Random) -> None:
        self.noise = noise  # typical size of the error, in the sensor's own units
        self.stuck = False  # set to True to freeze it on its last reading
        self._rng = rng
        self._last_reading = None

    def read(self, true_value: float) -> float:
        # Pick the error even when stuck, so that breaking one sensor doesn't
        # change the random numbers every other sensor gets.
        error = self._rng.gauss(0, self.noise)
        if self._last_reading is None or not self.stuck:
            self._last_reading = true_value + error
        return self._last_reading
