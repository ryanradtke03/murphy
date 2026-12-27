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

### 2. Both battery sensors freezing together hid a low battery (fixed)

- **Found:** 2026-12-26, by reading the code. Murphy did **not** find this: 5,000 random missions never lined it up. It was confirmed with a hand-written mission that starts at 25%, 3300 seconds into the orbit, and freezes both sensors after 1 second.
- **What happened:** both sensors froze at the same believable level, so they still agreed, and the brain trusted them while the real battery drained below 15% in normal mode.
- **Rule broken:** battery is never below 15% outside safe mode.
- **Fix:** a working sensor always wobbles a little. If both battery sensors repeat exactly the same reading for 10 seconds, the brain calls them frozen and goes to safe mode. It saves where they froze, so a reboot doesn't make it trust them again unless they start moving.
- **After the fix:** the hand-written mission passes, and Murphy's missions 1 to 5,000 broke no rules.
- **Regression test:** `tests/regressions/test_frozen_batteries.py`

## Planted bugs

Put in on purpose to measure Murphy, and never part of the real flight software. The ten were picked before measuring and none were swapped out afterwards. Each one was tried on missions 1, 2, 3 and so on up to 1,000, until one broke a rule. A catch only counts if the same mission passes without the bug.

**Result: 9 of 10 caught.** Measured 2026-12-27, after the fix for bug 2. Before it the result was also 9 of 10, and only "Battery sensor B is ignored" was caught sooner, by mission 7.

| Planted bug | Caught | First mission to catch it |
|---|---|---|
| Command IDs are lost in a reboot | yes | 1 |
| Command ID saved a second after running, not before | yes | 1 |
| A command repeated after a reboot gets no answer | yes | 1 |
| The checksum is never compared | yes | 2 |
| Safe mode starts at 12% battery, not 20% | yes | 3 |
| Safe mode still allows the thruster | yes | 10 |
| Battery sensor B is ignored | yes | 11 |
| Sensors are only checked every 10 minutes | yes | 35 |
| Only the newest command ID is remembered | yes | 95 |
| The higher battery sensor is trusted, not the lower | **no** | none in 1,000 |

**Why the miss:** the two sensors may only differ by 0.1 V, about 4% of charge, before the brain goes to safe mode anyway. So trusting the higher one starts safe mode at about 16% at worst, still above the 15% limit. The mistake uses up most of the safety margin without breaking a rule, and Murphy only sees broken rules.

To measure again: `PYTHONPATH=src python3 -m murphy.engine.planted`

## Shrinking

`engine/shrink.py` cuts a failed mission down to the events that matter. Measured 2026-12-27 on 90 failures, the first 10 from each of the 9 planted bugs that get caught: a failed mission has 20 events in the middle case (the median), and 2 after shrinking. The most left in any of them was 5. Safe mode starting too late often shrinks to 0 events, because a low battery at the start is enough on its own.

It only checks that the same rule still breaks, so if a mission has two causes for the same broken rule, it can end up on either one.

To try it: `PYTHONPATH=src python3 -m murphy.engine.shrink 95 --bug one-id`
