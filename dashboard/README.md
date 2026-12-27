# Mission control

The ground's view of the satellite. Four screens:

- **Timeline:** every reading on one scrolling time axis, with alerts, commands and replay.
- **Position:** a world map. The path is made up, because the simulator only knows the orbit's timing.
- **Launch:** pick one of Murphy's missions, or change it, and fly it in the simulator.
- **Results:** what Murphy found on the flight software, and on ten bugs planted on purpose.

To run it:

    npm install
    npm run dev        # then open the address it prints
    npm test

It needs Node 22.12 or newer, and `python3` to fly missions.

## What is real so far

- **Telemetry:** real output from the simulator and the flight software. Three missions are saved in
  `public/missions/`. Launching one, or opening one from the results, flies it on the spot.
- **Alerts:** worked out in the browser from that telemetry alone.
- **Length:** missions go around once (90 minutes) or twice (3 hours); you pick on the launch screen.
  Murphy's own test missions last one orbit, so its plans and its results only cover the first.
- **Results:** missions 1 to 1,000 on each version of the software, saved in `public/results.json`.
- **Command buttons:** not connected. They add a "not sent" line to the events.

After the Python code changes, run `npm run missions` (seconds) and `npm run results` (about
5 minutes on four cores) to fly everything again.

## How it fits together

`npm run dev` starts a small server on your own machine (`scripts/simulator.ts`). It passes mission
plans to `scripts/record.py`, which flies them. A built copy on a plain web host has no simulator, so
the timeline, map and results still work there, but launching a mission doesn't.

`src/source.ts` is the only file that knows where missions come from. When the live backend exists
(step 8), that file changes and the screens stay the same.
