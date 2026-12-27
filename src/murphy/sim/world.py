"""The world outside the satellite: time passing, and sun or shadow."""

ORBIT_SECONDS = 90 * 60
SHADOW_SECONDS = 35 * 60
SUN_SECONDS = ORBIT_SECONDS - SHADOW_SECONDS


class World:
    """Holds the mission clock. Time only moves when tick() is called."""

    def __init__(self) -> None:
        self.time = 0  # whole seconds since the mission started

    def tick(self, seconds: int) -> None:
        """Move time forward."""
        if seconds < 0:
            raise ValueError("time cannot go backwards")
        self.time += seconds

    @property
    def in_sun(self) -> bool:
        """True in the sunlit part of the orbit, which comes first."""
        seconds_into_orbit = self.time % ORBIT_SECONDS
        return seconds_into_orbit < SUN_SECONDS
