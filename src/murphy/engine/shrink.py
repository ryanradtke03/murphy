"""Cuts a failed mission down to the few events that cause the failure.

Run it from the repo folder, on a planted bug or on the real software:
PYTHONPATH=src python3 -m murphy.engine.shrink 95 --bug one-id
PYTHONPATH=src python3 -m murphy.engine.shrink 95
"""

import argparse
import sys
from contextlib import nullcontext
from dataclasses import replace

from murphy.engine.murphy import describe, fly
from murphy.engine.plan import Plan, make_plan
from murphy.engine.planted import BUGS_BY_NAME, installed


def shrink(plan: Plan) -> Plan:
    """Return a smaller plan that breaks the same rule.

    Throws away a block of events and flies again. If the same rule still breaks,
    they didn't matter, so they stay out. If not, they go back. It starts with half
    the events at a time, then smaller blocks, down to one. At the end, taking out
    any single event that's left would make the failure go away.
    """
    violation = fly(plan)
    if violation is None:
        raise ValueError(f"mission {plan.seed} breaks no rules, so there is nothing to shrink")

    # Whatever was due after the failure can't have caused it.
    events = [event for event in plan.events if event[0] <= violation.second]
    size = max(len(events) // 2, 1)
    while True:
        removed_any = False
        start = 0
        while start < len(events):
            fewer = events[:start] + events[start + size :]
            result = fly(replace(plan, events=tuple(fewer)))
            if result and result.rule == violation.rule:
                events = fewer
                removed_any = True
            else:
                start += size
        if size > 1:
            size //= 2
        elif not removed_any:
            return replace(plan, events=tuple(events))


def main() -> None:
    parser = argparse.ArgumentParser(description="Find the fewest events behind a failure.")
    parser.add_argument("seed", type=int)
    parser.add_argument("--bug", choices=list(BUGS_BY_NAME), help="plant this bug first")
    args = parser.parse_args()

    plan = make_plan(args.seed)
    with installed(BUGS_BY_NAME[args.bug]) if args.bug else nullcontext():
        if fly(plan) is None:
            sys.exit(f"mission {args.seed} breaks no rules, so there is nothing to shrink")
        small = shrink(plan)
        print(f"cut from {len(plan.events)} events to {len(small.events)}")
        describe(small, fly(small))


if __name__ == "__main__":
    main()
