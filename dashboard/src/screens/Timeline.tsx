import { useMemo, useState } from 'react'
import { Icon, type State } from '../components/Icon'
import { ReportTable } from '../components/ReportTable'
import { Tracks } from '../components/Tracks'
import { COMMAND_NAMES } from '../plan'
import { CAN_SEND, type Mission } from '../source'
import {
  BATTERY_GAP_LIMIT_MV,
  SAFE,
  SILENT_AFTER,
  TEMPERATURE_GAP_LIMIT_C,
  battery,
  batteryGap,
  clock,
  latestAt,
  temperatureA,
  temperatureGap,
} from '../telemetry'
import { missionEvents, modeSpans, sunSpans, type TimelineEvent } from '../track'
import type { Playback } from '../usePlayback'

const COMMAND_ICONS: Record<string, string> = {
  take_photo: 'M2 6h4l1.5-2h5L14 6h4v10H2zM13 11a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  fire_thruster: 'M7 2h6v6l3 5H4l3-5zM7 16v2M10 16v3M13 16v2',
  reboot: 'M15.5 6A7 7 0 1 0 17 10M16 2v4.5h-4.5',
}

export function Timeline({ mission, playback }: { mission: Mission; playback: Playback }) {
  const { reports, duration } = mission
  const [pressed, setPressed] = useState<TimelineEvent[]>([])
  const [pin, setPin] = useState<number | null>(null)
  const [showTable, setShowTable] = useState(false)
  const suns = useMemo(() => sunSpans(mission.start, duration), [mission, duration])
  const modes = useMemo(() => modeSpans(reports, duration), [reports, duration])
  const recorded = useMemo(() => missionEvents(mission), [mission])
  const events = useMemo(() => [...recorded, ...pressed].sort((a, b) => a.at - b.at), [recorded, pressed])

  const time = Math.floor(playback.time)
  const index = Math.max(0, latestAt(reports, time))
  const now = reports[index]
  const silent = time - now.time >= SILENT_AFTER
  const safe = now.mode === SAFE
  const mode = modes.findLast((span) => span.from <= time) ?? modes[0]
  const sun = suns.findLast((span) => span.from <= time) ?? suns[0]
  const batteriesDisagree = batteryGap(now) > BATTERY_GAP_LIMIT_MV
  const temperaturesDisagree = temperatureGap(now) > TEMPERATURE_GAP_LIMIT_C
  const happened = events.filter((event) => event.at <= time)

  const press = (name: string) => {
    const detail = 'You pressed this. Nothing is connected during a replay.'
    setPressed([...pressed, { at: time, state: 'off', title: `${name}: not sent`, detail, lane: 'commands' }])
  }

  return (
    <>
      <div className="status">
        <Status name="Mode" value={silent ? 'No signal' : safe ? 'Safe mode' : 'Normal'} state={silent || safe ? 'warning' : 'ok'}
          note={mode.from <= reports[0].time ? 'Since launch' : `Since ${clock(mode.from)}`} />
        <Status name="Battery sensors" value={batteriesDisagree ? 'Disagree' : 'Agree'} state={batteriesDisagree ? 'warning' : 'ok'}
          note={`${batteryGap(now)} mV apart, limit ${BATTERY_GAP_LIMIT_MV}`} />
        <Status name="Power" value={`${battery(now).toFixed(0)}%`} state={battery(now) < 20 ? 'warning' : 'ok'}
          note={sun.kind === 'sun' ? 'Charging' : 'On battery, in shadow'} />
        <Status name="Temperature" value={`${temperatureA(now).toFixed(1)}°C`} state={temperaturesDisagree ? 'warning' : 'ok'}
          note={temperaturesDisagree ? 'The two sensors disagree' : 'Both sensors agree'} />
        <Status name="Telemetry" value={silent ? 'Silent' : 'Receiving'} state={silent ? 'warning' : 'ok'}
          note={silent ? `Nothing heard for ${time - now.time} seconds` : 'One report a second'} />
        <Status name="Commands" value={CAN_SEND ? 'Connected' : 'Not connected'} state={CAN_SEND ? 'ok' : 'off'}
          note={CAN_SEND ? 'Ready to send' : 'Replay only'} />
      </div>

      <main>
        <Tracks reports={reports} duration={duration} playback={playback} suns={suns} modes={modes} events={events}
          pin={pin} onPin={setPin} />

        <section className="events">
          <h2>Events</h2>
          {happened.length === 0 && <p className="empty">Nothing has happened yet.</p>}
          <ul className="scroll">
            {happened.toReversed().map((event) => (
              <li key={`${event.at} ${event.title}`}>
                <button onClick={() => setPin(event.at)}>
                  <Icon state={event.state} />
                  <span><b>{event.title}</b><small>{event.detail}</small></span>
                  <time>{clock(event.at)}</time>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="commands">
          <h2>Send a command</h2>
          {!CAN_SEND && <p>Nothing is connected during a replay.</p>}
          {Object.entries(COMMAND_NAMES).map(([id, name]) => (
            <button key={id} onClick={() => press(name)}>
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d={COMMAND_ICONS[id]} /></svg>
              <b>{name}</b>
              <small>{id === 'reboot' ? 'Always allowed' : safe ? 'Refused in safe mode' : 'Allowed'}</small>
            </button>
          ))}
        </section>

        <div className="table-area">
          <button className="button" aria-expanded={showTable} onClick={() => setShowTable(!showTable)}>
            {showTable ? 'Hide' : 'Show'} the numbers as a table
          </button>
          {showTable && <ReportTable reports={reports} index={index} />}
        </div>
      </main>
    </>
  )
}

function Status({ name, value, note, state }: { name: string; value: string; note: string; state: State }) {
  return (
    <div>
      <span><Icon state={state} />{name}</span>
      <b>{value}</b>
      <small>{note}</small>
    </div>
  )
}
