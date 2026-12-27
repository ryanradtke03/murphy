from murphy.engine.orbit import fly_orbit


def test_same_seed_gives_exactly_the_same_telemetry():
    assert fly_orbit(seed=7).ground.telemetry == fly_orbit(seed=7).ground.telemetry
    assert fly_orbit(seed=7).ground.telemetry != fly_orbit(seed=8).ground.telemetry
