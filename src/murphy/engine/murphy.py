"""Murphy: flies random missions, breaks things and reports every broken rule.

Run it from the repo folder:
PYTHONPATH=src python3 -m murphy.engine.murphy               fly 200 missions
PYTHONPATH=src python3 -m murphy.engine.murphy --missions 5000 --first 1
PYTHONPATH=src python3 -m murphy.engine.murphy --replay 42   fly mission 42 and explain it
"""

import argparse
import sys
from typing import Optional

from murphy.engine.mission import Mission
from murphy.engine.plan import MISSION_SECONDS, Plan, make_plan
from murphy.engine.rules import ANSWERS, Referee, Violation


def fly(plan: Plan) -> Optional[Violation]:
    """Fly a plan until it ends or a rule breaks. The same plan always ends the same."""
    mission = Mission(plan.seed, plan.battery_percent, plan.start_time)
    referee = Referee(mission)
    waiting = list(reversed(plan.events))
    for second in range(MISSION_SECONDS):
        while waiting and waiting[-1][0] <= second:
            waiting.pop()[1].apply(mission)
        try:
            mission.tick()
        except Exception as error:  # software that crashed can't answer anything
            return Violation(second, ANSWERS, f"crashed: {type(error).__name__}: {error}")
        broken = referee.check()
        if broken:
            return Violation(second, *broken)
    return None


def replay(seed: int) -> bool:
    """Print what happens in one mission, and return True if every rule held."""
    plan = make_plan(seed)
    violation = fly(plan)
    end = violation.second if violation else MISSION_SECONDS
    print(f"mission {seed}: starts at {plan.battery_percent}% battery, "
          f"{plan.start_time}s into the orbit")
    for second, event in plan.events:
        if second <= end:
            print(f"  {second:4}s  {event}")
    if violation:
        print(f"  {violation.second:4}s  BROKE A RULE: {violation.rule}")
        print(f"         {violation.details}")
    else:
        print("  every rule held")
    return violation is None


def main() -> None:
    parser = argparse.ArgumentParser(description="Fly random missions and check the rules.")
    parser.add_argument("--missions", type=int, default=200)
    parser.add_argument("--first", type=int, default=1, help="seed of the first mission")
    parser.add_argument("--replay", type=int, metavar="SEED", help="fly and explain one mission")
    args = parser.parse_args()

    if args.replay is not None:
        sys.exit(0 if replay(args.replay) else 1)

    failed = 0
    for seed in range(args.first, args.first + args.missions):
        violation = fly(make_plan(seed))
        if violation:
            failed += 1
            print(f"mission {seed} at {violation.second}s: {violation.rule} ({violation.details})")
    print(f"{args.missions} missions flown, {failed} broke a rule")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
