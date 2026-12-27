import { useEffect, useState } from 'react'
import { Icon } from './components/Icon'
import { Launch } from './screens/Launch'
import { Position } from './screens/Position'
import { Results } from './screens/Results'
import { Timeline } from './screens/Timeline'
import { RECORDINGS, loadRecording, type Mission } from './source'
import { clock } from './telemetry'
import { usePlayback } from './usePlayback'

const SCREENS = ['timeline', 'position', 'launch', 'results'] as const
type Screen = (typeof SCREENS)[number]

const screenInAddress = (): Screen => SCREENS.find((screen) => `#${screen}` === location.hash) ?? 'timeline'

export function App() {
  const [screen, setScreen] = useState(screenInAddress)
  const [mission, setMission] = useState<Mission | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const update = () => setScreen(screenInAddress())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  const openRecording = (id: string) => {
    setError('')
    loadRecording(id).then(setMission, (reason: Error) => setError(reason.message))
  }
  useEffect(() => openRecording(RECORDINGS[0].id), [])

  const watch = (flown: Mission) => {
    setError('')
    setMission(flown)
    location.hash = 'timeline'
  }

  if (screen === 'launch' || screen === 'results') {
    return (
      <>
        <Header screen={screen}>
          <span className="soft">{screen === 'launch' ? 'Set up a simulated mission' : 'What Murphy found'}</span>
        </Header>
        {screen === 'launch' ? <Launch onLaunched={watch} /> : <Results onOpen={watch} />}
      </>
    )
  }
  if (!mission || error) {
    return (
      <>
        <Header screen={screen} />
        <p className="message" role={error ? 'alert' : 'status'}>{error || 'Loading mission…'}</p>
      </>
    )
  }
  return <Flight key={mission.id} mission={mission} screen={screen} onPick={openRecording} />
}

/** The timeline and the map share one clock, so switching between them keeps your place. */
function Flight({ mission, screen, onPick }: { mission: Mission; screen: Screen; onPick: (id: string) => void }) {
  const playback = usePlayback(mission.startAt, mission.reports[0].time, mission.duration)
  const time = Math.floor(playback.time)
  const flown = !RECORDINGS.some(({ id }) => id === mission.id)
  return (
    <>
      <Header screen={screen}>
        <label className="mission-picker">
          <Icon state="info" size={12} />
          <span>Replay</span>
          <select value={mission.id} onChange={(e) => onPick(e.target.value)}>
            {flown && <option value={mission.id}>{mission.name}</option>}
            {RECORDINGS.map(({ id, name }) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
        </label>
        <div className="mission-time">
          <span>Mission time</span>
          <output>{clock(time)}</output>
        </div>
      </Header>
      {screen === 'timeline' ? (
        <Timeline mission={mission} playback={playback} />
      ) : (
        <Position mission={mission} playback={playback} />
      )}
    </>
  )
}

function Header({ screen, children }: { screen: Screen; children?: React.ReactNode }) {
  return (
    <header>
      <h1>Murphy mission control</h1>
      <nav aria-label="Screens">
        {SCREENS.map((name) => (
          <a key={name} href={`#${name}`} aria-current={name === screen ? 'page' : undefined}>
            {name.charAt(0).toUpperCase() + name.slice(1)}
          </a>
        ))}
      </nav>
      {children}
    </header>
  )
}
