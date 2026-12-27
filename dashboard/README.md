# Mission control

The ground's view of the satellite: live status, alerts, commands and mission replay.

    npm install
    npm run dev        # then open the address it prints
    npm test

It needs Node 22.12 or newer.

## What is real so far

- **Telemetry:** real output from the simulator and the brain, recorded into `public/missions/`.
  Run `npm run missions` to fly them again after the Python code changes.
- **Alerts:** worked out in the browser from that telemetry alone.
- **Command log:** the commands and replies from the recorded mission are real.
- **Command buttons:** not connected. They add a "not sent" line to the log.

`src/source.ts` is the only file that knows the data is a recording. When the live backend
exists (step 8), that file changes and the screens stay the same.
