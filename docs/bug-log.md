# Bug log

## Real bugs

Bugs in the flight software that nobody planted.

### 1. A wildly wrong sensor crashed the flight software (fixed)

- **Found:** 2026-12-26. Murphy flew missions 1 to 5,000 and 316 of them ended in this crash. Mission 45 was the first.
- **What happened:** the brain did notice the bad reading and switched to safe mode. Then it tried to report that reading, the number didn't fit in its telemetry field, and the software crashed. Temperatures beyond about 327 C either way and negative battery voltages both did it.
- **Rule broken:** the satellite always answers commands.
- **Fix:** a reading that doesn't fit is sent as the closest number that does (`_fit` in `flight/brain.py`).
- **After the fix:** the same 5,000 missions broke no rules.
- **Regression test:** `tests/regressions/test_wild_sensor.py`

## Known gaps

### Both battery sensors freezing together (open)

If both battery sensors freeze at the same believable level, they still agree, so the brain trusts them while the real battery drains below 15% in normal mode. This breaks the battery rule.

Murphy did **not** find this: 5,000 random missions never lined it up. It came from reading the code, and was confirmed with a hand-written mission (start at 25%, 3300 seconds into the orbit, freeze both sensors after 1 second, and the rule breaks at 1439 seconds). The "one bad sensor" rule doesn't cover it, because this takes two.

## Planted bugs

Put in on purpose to measure Murphy, and never part of the real flight software. The ten were picked before measuring and none were swapped out afterwards. Each one was tried on missions 1, 2, 3 and so on up to 1,000, until one broke a rule. A catch only counts if the same mission passes without the bug.

**Result: 9 of 10 caught.** Measured 2026-12-26.

| Planted bug | Caught | First mission to catch it |
|---|---|---|
| Command IDs are lost in a reboot | yes | 1 |
| Command ID saved a second after running, not before | yes | 1 |
| A command repeated after a reboot gets no answer | yes | 1 |
| The checksum is never compared | yes | 2 |
| Safe mode starts at 12% battery, not 20% | yes | 3 |
| Battery sensor B is ignored | yes | 7 |
| Safe mode still allows the thruster | yes | 10 |
| Sensors are only checked every 10 minutes | yes | 35 |
| Only the newest command ID is remembered | yes | 95 |
| The higher battery sensor is trusted, not the lower | **no** | none in 1,000 |

**Why the miss:** the two sensors may only differ by 0.1 V, about 4% of charge, before the brain goes to safe mode anyway. So trusting the higher one starts safe mode at about 16% at worst, still above the 15% limit. The mistake uses up most of the safety margin without breaking a rule, and Murphy only sees broken rules.

To measure again: `PYTHONPATH=src python3 -m murphy.engine.planted`
