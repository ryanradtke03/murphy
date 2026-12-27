"""Fly Murphy's missions on the flight software, and on every planted bug, for the results screen.

Run it from the dashboard folder: npm run results
It uses every core and takes about 5 minutes on four. Add -- --missions 100 for a quick look.
"""

import argparse
import json
from multiprocessing import Pool
from pathlib import Path
from typing import Optional

from murphy.engine.murphy import fly
from murphy.engine.plan import make_plan
from murphy.engine.planted import BUGS, fly_with_bug
from murphy.engine.rules import RULES, Violation
from record import event_to_json

OUTPUT = Path(__file__).parent.parent / "public" / "results.json"
EVENTS_SHOWN = 4  # how much of the lead-up to keep for each failure
BATCH = 25


def fly_batch(job: tuple[int, int, int]) -> tuple[int, list[tuple[int, Violation]]]:
    version, first, last = job  # version 0 is the real software, then the planted bugs
    failures = []
    for seed in range(first, last + 1):
        violation: Optional[Violation] = (
            fly_with_bug(BUGS[version - 1], seed) if version else fly(make_plan(seed))
        )
        if violation:
            failures.append((seed, violation))
    return version, failures


def describe(seed: int, violation: Violation) -> dict:
    plan = make_plan(seed)
    before = [event for event in plan.events if event[0] <= violation.second]
    return {
        "seed": seed,
        "at": violation.second,
        "rule": RULES.index(violation.rule),
        "details": violation.details,
        "battery": plan.battery_percent,
        "events": [event_to_json(*event) for event in before[-EVENTS_SHOWN:]],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Save Murphy's results for the dashboard.")
    parser.add_argument("--missions", type=int, default=1000)
    missions = parser.parse_args().missions

    jobs = [
        (version, first, min(first + BATCH - 1, missions))
        for first in range(1, missions + 1, BATCH)
        for version in range(len(BUGS) + 1)
    ]
    found: list[list[tuple[int, Violation]]] = [[] for _ in range(len(BUGS) + 1)]
    with Pool() as pool:
        for done, (version, failures) in enumerate(pool.imap_unordered(fly_batch, jobs), 1):
            found[version] += failures
            print(f"\r{done} of {len(jobs)} batches flown", end="", flush=True)
    print()

    names = [(None, "Current version")] + [(bug.name, bug.description) for bug in BUGS]
    versions = [
        {
            "bug": name,
            "description": description,
            "failures": [describe(*failure) for failure in sorted(failures, key=lambda f: f[0])],
        }
        for (name, description), failures in zip(names, found)
    ]
    results = {"missions": missions, "rules": RULES, "versions": versions}
    OUTPUT.write_text(json.dumps(results, separators=(",", ":")))
    print(f"saved {OUTPUT.name}")


if __name__ == "__main__":
    main()
