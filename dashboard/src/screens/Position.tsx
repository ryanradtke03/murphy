import { useMemo } from 'react'
import { Icon, type State } from '../components/Icon'
import { Player } from '../components/Player'
import { LAND } from '../land'
import {
  LOS_ANGELES,
  TILT,
  findPasses,
  groundTrack,
  headingAt,
  nightOutline,
  placeAt,
  reachOutline,
  type Place,
} from '../orbit'
import type { Mission } from '../source'
import { ORBIT_SECONDS, clock, shortClock } from '../telemetry'
import { missionEvents, modeSpans, sunSpans } from '../track'
import type { Playback } from '../usePlayback'

// The part of the map worth showing: 80° north to 60° south, where the orbit goes.
const MAP = { top: 80, height: 140 }
const GRID =
  [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150].map((x) => `M${x} -80V60`).join('') +
  [-60, -30, 0, 30].map((y) => `M-180 ${y}H180`).join('')

const onMap = ([latitude, longitude]: Place) => ({
  left: `${((longitude + 180) / 360) * 100}%`,
  top: `${((MAP.top - latitude) / MAP.height) * 100}%`,
})
const degrees = (value: number, plus: string, minus: string) =>
  `${Math.abs(value).toFixed(1)}° ${value < 0 ? minus : plus}`

export function Position({ mission, playback }: { mission: Mission; playback: Playback }) {
  const { start, duration } = mission
  const time = Math.floor(playback.time)
  const inOrbit = start + time
  const end = start + duration

  const suns = useMemo(() => sunSpans(start, duration + ORBIT_SECONDS), [start, duration])
  const modes = useMemo(() => modeSpans(mission.reports, duration), [mission, duration])
  const events = useMemo(() => missionEvents(mission), [mission])
  const passes = useMemo(() => findPasses(LOS_ANGELES, start, end + ORBIT_SECONDS), [start, end])
  const nextOrbit = useMemo(() => groundTrack(end, end + ORBIT_SECONDS), [end])

  const here = placeAt(inOrbit)
  const sun = suns.findLast((span) => span.from <= time)!
  const mode = modes.findLast((span) => span.from <= time) ?? modes[0]
  const pass = passes.find((candidate) => candidate.to >= inOrbit)
  const inRange = pass !== undefined && pass.from <= inOrbit
  const passNote = !pass
    ? 'No more passes this orbit'
    : inRange
      ? `Leaves in ${shortClock(pass.to - inOrbit)}`
      : `Next pass in ${shortClock(pass.from - inOrbit)}`

  return (
    <main>
      <section className="position" aria-label="Position map">
        <div className="map">
          <svg viewBox="-180 -80 360 140" preserveAspectRatio="none" role="img" aria-label="World map with the satellite's path">
            <path className="land" d={LAND} />
            <path className="lines" d={GRID} />
            <path className="dark" d={nightOutline(inOrbit)} />
            <path className="next" d={nextOrbit} />
            <path className="rest" d={groundTrack(inOrbit, end)} />
            <path className="done" d={groundTrack(start, inOrbit)} />
            <path className="reach" d={reachOutline(here)} />
          </svg>
          <div className="city" style={onMap(LOS_ANGELES)}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 1l7 7-7 7-7-7z" fill={inRange ? 'var(--ok)' : 'var(--ink)'} stroke="var(--background)" />
            </svg>
            <span>Los Angeles</span>
          </div>
          {events.filter((event) => event.at <= time).map((event) => (
            <button key={`${event.at} ${event.title}`} style={onMap(placeAt(start + event.at))} title={event.title}
              aria-label={`${event.title} at ${clock(event.at)}`} onClick={() => playback.seek(event.at)}>
              <Icon state={event.state} size={15} />
            </button>
          ))}
          <div className="craft" style={onMap(here)}>
            <svg width="44" height="44" viewBox="-22 -22 44 44" aria-hidden="true" style={{ transform: `rotate(${headingAt(inOrbit)}deg)` }}>
              <circle r="19" />
              <path className="panels" d="M-4-15h8v9h-8zM-4 6h8v9h-8z" />
              <path d="M-6-5H6v10H-6zM9-3l5 3-5 3z" />
            </svg>
          </div>
        </div>
        <div className="key">
          <span><i className="done" />Flown</span>
          <span><i className="rest" />Rest of this orbit</span>
          <span><i className="next" />Next orbit</span>
          <span><i className="reach" />Ground it can reach by radio</span>
          <span><i className="dark" />Night</span>
        </div>
        <Player playback={playback} atEnd={playback.time >= duration}>
          <input type="range" min={mission.reports[0].time} max={duration} value={time} aria-label="Mission time"
            aria-valuetext={clock(time)} onChange={(e) => playback.seek(Number(e.target.value))} />
        </Player>
      </section>

      <section className="readouts" aria-label="Where it is now">
        <h2>Where it is now</h2>
        <div>
          <Readout name="Latitude" value={degrees(here[0], 'N', 'S')} note={`Reaches ${TILT}° north and south`} />
          <Readout name="Longitude" value={degrees(here[1], 'E', 'W')} note="Shifts 22.5° west each orbit" />
          <Readout name="Height" value="281 km" note="For a 90 minute orbit" />
          <Readout name="Speed" value="7.7 km/s" note="Once around in 90 minutes" />
          <Readout name="Sunlight" value={sun.kind === 'sun' ? 'In sunlight' : 'In shadow'}
            note={`${sun.kind === 'sun' ? 'Sunset' : 'Sunrise'} in ${shortClock(sun.to - time)}`} />
          <Readout name="Los Angeles" value={inRange ? 'In range' : 'Out of range'} note={passNote} state={inRange ? 'ok' : 'off'} />
          <Readout name="Mode" value={mode.text} note="From the recording" state={mode.kind === 'normal' ? 'ok' : 'warning'} />
        </div>
        <p>
          This path is made up. The simulator has no position yet, and its radio always reaches the ground.
          The path and passes here are worked out from the orbit time.
        </p>
      </section>
    </main>
  )
}

function Readout({ name, value, note, state }: { name: string; value: string; note: string; state?: State }) {
  return (
    <div>
      <span>{state && <Icon state={state} />}{name}</span>
      <b>{value}</b>
      <small>{note}</small>
    </div>
  )
}
