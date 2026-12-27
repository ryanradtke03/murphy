import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../components/Icon'
import { describeEvent, explain, laneOf, sentence } from '../plan'
import { flyMission, loadPlan, loadResults, type Mission, type Results as Data, type Version } from '../source'
import { clock } from '../telemetry'

const COLUMNS = 50 // missions in a row of the grid

/** Why Murphy can't catch a bug, for the ones we have looked into. */
const WHY_MISSED: Record<string, string> = {
  'higher-sensor':
    'The two sensors can only differ by about 4% before safe mode starts anyway, so trusting the higher one never breaks a rule.',
}

const count = (n: number) => n.toLocaleString('en-US')

export function Results({ onOpen }: { onOpen: (mission: Mission) => void }) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    loadResults().then(setData, (reason: Error) => setError(reason.message))
  }, [])

  if (!data) return <p className="message" role={error ? 'alert' : 'status'}>{error || 'Loading results…'}</p>
  return <Browse data={data} onOpen={onOpen} />
}

function Browse({ data, onOpen }: { data: Data; onOpen: (mission: Mission) => void }) {
  const { missions, rules, versions } = data
  const [current, ...planted] = versions
  // The real software has nothing to look into when every rule holds, so open on the first planted bug.
  const [picked, setPicked] = useState(current.failures.length > 0 ? 0 : 1)
  const [selected, setSelected] = useState(0)
  const version = versions[picked]
  const { failures } = version
  const caught = planted.filter((bug) => bug.failures.length > 0).length

  const pick = (index: number) => {
    setPicked(index)
    setSelected(0)
  }
  const versionButton = (index: number, label: React.ReactNode, result: string) => (
    <button key={index} aria-pressed={index === picked} onClick={() => pick(index)}>{label}<span>{result}</span></button>
  )

  const missed = version.bug !== null && failures.length === 0
  const headline = failures.length > 0
    ? `${count(failures.length)} of ${count(missions)} missions broke a rule`
    : missed ? 'Murphy missed this one' : `Every rule held in all ${count(missions)} missions`
  const note = failures.length > 0
    ? `Mission ${failures[0].seed} was the first to catch it.`
    : missed
      ? (WHY_MISSED[version.bug!] ?? 'No mission noticed that anything was wrong.')
      : 'Murphy threw in lost messages, reboots, broken sensors and power cuts at random.'

  return (
    <main className="results">
      <section className="versions" aria-label="Flight software versions">
        <h2>Flight software</h2>
        {versionButton(0, <><Icon state={current.failures.length ? 'warning' : 'ok'} /><b>{current.description}</b></>,
          current.failures.length ? count(current.failures.length) : 'None broke')}
        <div>
          <h3>Bugs planted on purpose</h3>
          <p>Murphy caught {caught} of {planted.length}. The number is how many missions broke a rule.</p>
        </div>
        {planted.map((bug, i) => versionButton(i + 1, <b>{bug.description}</b>, bug.failures.length ? count(bug.failures.length) : 'Missed'))}
      </section>

      <section className="flights" aria-label="Missions">
        <div className="summary">
          <span>{version.bug ? `Planted bug: ${version.description.charAt(0).toLowerCase()}${version.description.slice(1)}` : version.description}</span>
          <h2>{headline}</h2>
          <p>{note}</p>
        </div>
        <Grid version={version} missions={missions} selected={selected} onSelect={setSelected} />
        <h3>The five rules</h3>
        {rules.map((rule, i) => {
          const broke = failures.filter((failure) => failure.rule === i).length
          return (
            <div key={rule} className="rule">
              <span><Icon state={broke ? 'warning' : 'ok'} />{sentence(rule)}</span>
              <i><i style={{ width: `${(100 * broke) / missions}%` }} /></i>
              <small>{broke ? `${count(broke)} broke it` : 'Held'}</small>
            </div>
          )
        })}
      </section>

      <section className="failure" aria-label="Selected mission">
        {failures.length > 0 ? (
          <FailureDetails key={`${picked} ${selected}`} data={data} version={version} selected={selected} onSelect={setSelected} onOpen={onOpen} />
        ) : (
          <>
            <h2>Nothing to look into</h2>
            <p>
              {missed
                ? 'No mission broke a rule with this bug, so there is no failure to open.'
                : 'When a mission breaks a rule, it shows up here with the moment it broke and what led up to it. Pick a planted bug to see one.'}
            </p>
          </>
        )}
      </section>
    </main>
  )
}

interface GridProps {
  version: Version
  missions: number
  selected: number
  onSelect: (index: number) => void
}

/** One square for each mission, 10 units apart. */
function Grid({ version, missions, selected, onSelect }: GridProps) {
  const { failures } = version
  const [hover, setHover] = useState(0) // a mission number, or 0
  const rows = Math.ceil(missions / COLUMNS)

  const [held, broke] = useMemo(() => {
    const failed = new Set(failures.map((failure) => failure.seed))
    const paths = ['', '']
    for (let seed = 1; seed <= missions; seed++) paths[failed.has(seed) ? 1 : 0] += square(seed, 8)
    return paths
  }, [failures, missions])

  const missionUnder = (e: React.MouseEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    const column = Math.floor(((e.clientX - box.left) / box.width) * COLUMNS)
    const row = Math.floor(((e.clientY - box.top) / box.height) * rows)
    return Math.min(missions, Math.max(1, row * COLUMNS + column + 1))
  }
  const hovered = failures.find((failure) => failure.seed === hover)

  return (
    <div className="grid-area">
      <div className="heading">
        <h3>Every mission</h3>
        <div className="key"><span><i className="held" />Every rule held</span><span><i className="broke" />Broke a rule</span></div>
      </div>
      <svg viewBox={`0 0 ${COLUMNS * 10} ${rows * 10}`} role="img" className={failures.length ? 'clickable' : undefined}
        aria-label={`${count(missions)} missions, ${count(failures.length)} broke a rule`}
        onMouseMove={(e) => setHover(missionUnder(e))} onMouseLeave={() => setHover(0)}
        onClick={(e) => {
          const index = failures.findIndex((failure) => failure.seed === missionUnder(e))
          if (index >= 0) onSelect(index)
        }}>
        <path className="held" d={held} />
        <path className="broke" d={broke} />
        {failures[selected] && <path className="ring" d={square(failures[selected].seed, 9)} />}
      </svg>
      <div className="grid-notes">
        <span>Mission 1</span>
        <b>{hover > 0 && `Mission ${hover}, ${hovered ? `broke at ${clock(hovered.at)}` : 'every rule held'}`}</b>
        <span>{count(missions)}</span>
      </div>
    </div>
  )
}

function square(seed: number, size: number): string {
  const column = (seed - 1) % COLUMNS
  const row = Math.floor((seed - 1) / COLUMNS)
  const inset = (10 - size) / 2
  return `M${column * 10 + inset} ${row * 10 + inset}h${size}v${size}h-${size}z`
}

interface FailureProps {
  data: Data
  version: Version
  selected: number
  onSelect: (index: number) => void
  onOpen: (mission: Mission) => void
}

function FailureDetails({ data, version, selected, onSelect, onOpen }: FailureProps) {
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState('')
  const { failures } = version
  const failure = failures[selected]
  const step = (by: number) => onSelect((selected + by + failures.length) % failures.length)
  const realSoftwareFailsToo = data.versions[0].failures.some(({ seed }) => seed === failure.seed)

  const open = async () => {
    setOpening(true)
    setError('')
    try {
      const plan = await loadPlan(failure.seed)
      const name = version.bug ? `Mission ${failure.seed}, planted bug` : `Mission ${failure.seed}`
      onOpen(await flyMission(plan, name, { bug: version.bug }))
    } catch (reason) {
      setError((reason as Error).message)
      setOpening(false)
    }
  }

  return (
    <>
      <div className="heading">
        <h2>Mission {failure.seed}</h2>
        <span className="soft">{count(selected + 1)} of {count(failures.length)}</span>
        <button className="button" aria-label="Previous mission that broke a rule" onClick={() => step(-1)}><Arrow d="M9 2L4 7l5 5" /></button>
        <button className="button" aria-label="Next mission that broke a rule" onClick={() => step(1)}><Arrow d="M5 2l5 5-5 5" /></button>
      </div>
      <div className="what">
        <Icon state="warning" size={16} />
        <div>
          <b>{sentence(data.rules[failure.rule])}</b>
          <p>{explain(failure.details)}</p>
        </div>
      </div>
      <dl>
        <div><dt>Broke at</dt><dd>{clock(failure.at)}</dd></div>
        <div><dt>Started with</dt><dd>{failure.battery}% battery</dd></div>
      </dl>
      <h3>What led up to it</h3>
      <ol>
        {failure.events.map((event, i) => (
          <li key={i}><time>{clock(event.at)}</time><i className={laneOf(event)} />{describeEvent(event)}</li>
        ))}
        <li><time>{clock(failure.at)}</time><Icon state="warning" size={12} /><b>Rule broken</b></li>
      </ol>
      <div className="open">
        <button className="main-button" disabled={opening} onClick={open}>{opening ? 'Flying it again…' : 'Open on the timeline'}</button>
        {error && <p role="alert">{error}</p>}
        {version.bug && !realSoftwareFailsToo && <p>Fly mission {failure.seed} on the current version and every rule holds.</p>}
      </div>
    </>
  )
}

const Arrow = ({ d }: { d: string }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d={d} /></svg>
)
