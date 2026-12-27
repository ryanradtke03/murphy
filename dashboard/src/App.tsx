import { useEffect, useMemo, useState } from 'react'
import { findAlerts } from './alerts'
import { Alerts } from './components/Alerts'
import { Commands } from './components/Commands'
import { Orbit } from './components/Orbit'
import { ReportTable } from './components/ReportTable'
import { Strip, type Series } from './components/Strip'
import { MISSIONS, loadMission, type Mission } from './source'
import {
  SAFE,
  battery,
  batteryA,
  batteryB,
  clock,
  inSun,
  latestAt,
  solarWatts,
  temperatureA,
  temperatureB,
} from './telemetry'
import { SPEEDS, usePlayback } from './usePlayback'

const SENSOR_A = '#6f8cff'
const SENSOR_B = '#e0729c'
const BATTERY: Series[] = [
  { name: 'A', color: SENSOR_A, value: batteryA },
  { name: 'B', color: SENSOR_B, value: batteryB },
]
const SOLAR: Series[] = [{ name: '', color: '#ffd76a', value: solarWatts }]
const TEMPERATURE: Series[] = [
  { name: 'A', color: SENSOR_A, value: temperatureA },
  { name: 'B', color: SENSOR_B, value: temperatureB },
]
const SILENT_AFTER = 3 // seconds without a report before saying so

export function App() {
  const [missionId, setMissionId] = useState(MISSIONS[0].id)
  const [mission, setMission] = useState<Mission | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let current = true // ignore a slow load if another mission was picked since
    setError('')
    loadMission(missionId).then(
      (loaded) => current && setMission(loaded),
      (reason: Error) => current && setError(reason.message),
    )
    return () => {
      current = false
    }
  }, [missionId])

  return (
    <>
      <header>
        <h1>Murphy mission control</h1>
        <label htmlFor="mission">Mission</label>
        <select id="mission" value={missionId} onChange={(e) => setMissionId(e.target.value)}>
          {MISSIONS.map(({ id, name }) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
        <p className="source"><b>Recording</b> from the simulator, not a live satellite</p>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      {!mission && !error && <p className="error">Loading mission…</p>}
      {mission && <Console key={mission.id} mission={mission} />}
    </>
  )
}

function Console({ mission }: { mission: Mission }) {
  const { reports, duration } = mission
  const firstReport = reports[0].time
  const playback = usePlayback(mission.startAt, firstReport, duration)
  const [hover, setHover] = useState<number | null>(null)
  const [showTable, setShowTable] = useState(false)
  const allAlerts = useMemo(() => findAlerts(reports), [reports])

  const time = Math.floor(playback.time)
  const index = latestAt(reports, time)
  const now = reports[index]
  const silence = time - now.time
  const silent = silence >= SILENT_AFTER
  const safe = now.mode === SAFE
  const sunlit = inSun(now)
  const alerts = allAlerts.filter((alert) => alert.time <= time)
  const shared = { reports, duration, time, hover, onHover: setHover, onSeek: playback.seek }

  return (
    <main>
      <div className="top">
        <div className="sky">
          <Orbit time={time} sunlit={sunlit} safe={safe} />
          <div className={safe || silent ? 'mode safe' : 'mode'}>
            <strong>{silent ? 'No signal' : safe ? 'Safe mode' : 'Normal mode'}</strong>
            <span>
              {silent ? `Nothing heard for ${silence} seconds` : `${sunlit ? 'In sunlight' : 'In shadow'}, report ${now.sequence}`}
            </span>
          </div>
        </div>

        <div className="strips">
          <p className="about">{mission.about}</p>
          <Strip {...shared} name="Battery" unit="%" digits={0} series={BATTERY} headline={battery} range={[0, 105]} ticks={[0, 50, 100]}
            limit={{ value: 20, label: 'Safe mode below 20%' }} />
          <Strip {...shared} name="Solar power" unit=" W" digits={1} series={SOLAR} headline={solarWatts} range={[0, 10]} ticks={[0, 5, 10]}
            note={sunlit ? 'Charging' : 'Running on battery'} />
          <Strip {...shared} name="Temperature" unit="°C" digits={1} series={TEMPERATURE} headline={temperatureA}
            range={[-10, 40]} ticks={[0, 20, 40]} />

          <div className="player">
            <button className="play" onClick={playback.toggle}>
              {playback.running ? 'Pause' : playback.time >= duration ? 'Play again' : 'Play'}
            </button>
            <input id="scrubber" type="range" min={firstReport} max={duration} value={time} aria-label="Mission time"
              aria-valuetext={clock(time)} onChange={(e) => playback.seek(Number(e.target.value))} />
            <output>{clock(time)}</output>
            <div className="speeds" role="group" aria-label="Replay speed">
              {SPEEDS.map((speed) => (
                <button key={speed} aria-pressed={speed === playback.speed} onClick={() => playback.setSpeed(speed)}>
                  {speed}x
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="panels">
        <Alerts alerts={alerts} onSeek={playback.seek} />
        <Commands time={time} sent={mission.commands} />
      </div>

      <button className="toggle-table" aria-expanded={showTable} onClick={() => setShowTable(!showTable)}>
        {showTable ? 'Hide' : 'Show'} telemetry table
      </button>
      {showTable && <ReportTable reports={reports} index={index} />}
    </main>
  )
}
