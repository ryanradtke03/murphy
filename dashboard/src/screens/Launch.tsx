import { useEffect, useRef, useState } from 'react'
import { Choice } from '../components/Choice'
import { Icon } from '../components/Icon'
import { describeEvent, laneOf, type Lane, type Plan, type PlanEvent } from '../plan'
import { flyMission, loadPlan, type Mission } from '../source'
import { MOST_ORBITS, ORBIT_SECONDS, SUN_SECONDS, clock } from '../telemetry'
import { sunSpans } from '../track'

const FIRST_SEED = 7
const HIGHEST_SEED = 100_000
const COUNTDOWN = 3 // seconds
const SAFE_MODE_BELOW = 20 // percent

const LENGTHS = [
  { value: 1, text: 'One orbit' },
  { value: 2, text: 'Two orbits' },
]

const LANES: { id: Lane; name: string }[] = [
  { id: 'command', name: 'Commands' },
  { id: 'radio', name: 'Radio trouble' },
  { id: 'satellite', name: 'Satellite trouble' },
]

/** What can be added by hand. */
const CHOICES: Omit<PlanEvent, 'at'>[] = [
  { do: 'send', what: 'take_photo' },
  { do: 'send', what: 'fire_thruster' },
  { do: 'send', what: 'reboot' },
  { do: 'drop', what: 'uplink' },
  { do: 'drop', what: 'downlink' },
  { do: 'corrupt', what: 'uplink' },
  { do: 'delay', what: 'uplink', amount: 20 },
  { do: 'duplicate', what: 'uplink', amount: 20 },
  { do: 'stick', what: 'battery_a' },
  { do: 'stick', what: 'battery_b' },
  { do: 'stick', what: 'temperature_a' },
  { do: 'stick', what: 'temperature_b' },
  { do: 'reboot' },
  { do: 'cut_power' },
]

export function Launch({ onLaunched }: { onLaunched: (mission: Mission) => void }) {
  const [seed, setSeed] = useState(String(FIRST_SEED))
  const [plan, setPlan] = useState<Plan | null>(null)
  const [orbits, setOrbits] = useState(MOST_ORBITS)
  const [edited, setEdited] = useState(false)
  const [error, setError] = useState('')
  const [choice, setChoice] = useState(0)
  const [minute, setMinute] = useState('45')
  const [count, setCount] = useState<number | null>(null)
  const request = useRef(0) // so a slow answer can't replace a newer one

  const pickSeed = (text: string) => {
    setSeed(text)
    const number = Number(text)
    if (!Number.isInteger(number) || number < 1 || number > HIGHEST_SEED) return
    const mine = ++request.current
    loadPlan(number).then(
      (loaded) => {
        if (mine !== request.current) return
        setPlan(loaded)
        setEdited(false)
        setError('')
      },
      (reason: Error) => mine === request.current && setError(reason.message),
    )
  }
  useEffect(() => pickSeed(String(FIRST_SEED)), [])

  // Count down, then fly. Leaving the screen or pressing Cancel stops it.
  useEffect(() => {
    if (count === null || !plan) return
    let cancelled = false
    if (count > 0) {
      const timer = setTimeout(() => setCount(count - 1), 1000)
      return () => clearTimeout(timer)
    }
    const events = plan.events.filter((event) => event.at < orbits * ORBIT_SECONDS)
    flyMission({ ...plan, events }, edited ? `Mission ${plan.seed}, changed` : `Mission ${plan.seed}`, { orbits }).then(
      (mission) => !cancelled && onLaunched(mission),
      (reason: Error) => {
        if (cancelled) return
        setError(reason.message)
        setCount(null)
      },
    )
    return () => {
      cancelled = true
    }
  }, [count])

  if (!plan) {
    return <p className="message" role={error ? 'alert' : 'status'}>{error || 'Loading the mission plan…'}</p>
  }

  const change = (changes: Partial<Plan>) => {
    setPlan({ ...plan, ...changes })
    setEdited(true)
  }
  const duration = orbits * ORBIT_SECONDS
  const percent = (seconds: number) => `${(100 * seconds) / duration}%`
  // Events past the end stay in the plan, so they come back if you pick two orbits again.
  const events = plan.events.filter((event) => event.at < duration)
  const leftOut = plan.events.length - events.length
  const at = Math.round(Number(minute) * 60)
  const canAdd = minute !== '' && at >= 0 && at < duration
  const add = (e: React.FormEvent) => {
    e.preventDefault()
    // The sort keeps the order of events in the same second, so new trouble can't jump the queue.
    if (canAdd) change({ events: [...plan.events, { at, ...CHOICES[choice] }].sort((a, b) => a.at - b.at) })
  }
  const commands = events.filter((event) => laneOf(event) === 'command').length
  const startMinute = Math.floor(plan.start / 60)
  const sunny = plan.start < SUN_SECONDS
  const low = plan.battery < SAFE_MODE_BELOW

  return (
    <main className="launch">
      <section className="setup" aria-label="Setup">
        <h2>Setup</h2>
        <div>
          <label htmlFor="seed">Mission number</label>
          <div className="seed">
            <input id="seed" type="number" min="1" max={HIGHEST_SEED} value={seed} onChange={(e) => pickSeed(e.target.value)} />
            <button className="button" onClick={() => pickSeed(String(1 + Math.floor(Math.random() * 1000)))}>Pick at random</button>
          </div>
          <p>Murphy turns the number into a plan for the first orbit. The same number always gives the same mission.</p>
        </div>
        <div className="length">
          <span>Mission length</span>
          <Choice label="Mission length" options={LENGTHS} value={orbits} onPick={setOrbits} />
        </div>
        <div>
          <div className="amount">
            <label htmlFor="battery">Battery at the start</label>
            <b>{plan.battery}<small> %</small></b>
          </div>
          <input id="battery" type="range" min="10" max="100" value={plan.battery} onChange={(e) => change({ battery: Number(e.target.value) })} />
          <p><Icon state={low ? 'warning' : 'ok'} size={12} />{low ? 'Below 20%, so it starts in safe mode' : 'Starts in normal mode'}</p>
        </div>
        <div>
          <div className="amount">
            <label htmlFor="start">Where in the orbit</label>
            <b>{startMinute}<small> min</small></b>
          </div>
          <input id="start" type="range" min="0" max="89" value={startMinute} onChange={(e) => change({ start: Number(e.target.value) * 60 })} />
          <p>
            {sunny
              ? `Starts in sunlight, shadow in ${Math.ceil((SUN_SECONDS - plan.start) / 60)} min`
              : `Starts in shadow, sunrise in ${Math.ceil((ORBIT_SECONDS - plan.start) / 60)} min`}
          </p>
        </div>
        <div className="go">
          {error && <p role="alert">{error}</p>}
          {count === null ? (
            <>
              <p>{orbits === 1 ? 'One orbit, 90 minutes.' : 'Two orbits, 3 hours.'} {commands} {commands === 1 ? 'command' : 'commands'}, {events.length - commands} things going wrong.{leftOut > 0 && ` ${leftOut} in the second orbit left out.`}</p>
              <button className="main-button" onClick={() => setCount(COUNTDOWN)}>Launch mission</button>
            </>
          ) : (
            <div className="countdown" role="status">
              <span>{count > 0 ? <>Launching in <b>{count}</b></> : 'Flying the mission…'}</span>
              <button className="button" onClick={() => setCount(null)}>Cancel</button>
            </div>
          )}
        </div>
      </section>

      <section className="plan" aria-label="Mission plan">
        <div className="heading">
          <h2>Mission plan</h2>
          <span className="soft">{edited ? `Changed from mission ${plan.seed}` : `Mission ${plan.seed}, as Murphy made it`}</span>
        </div>
        <div className="lanes">
          <div>
            <span>Sunlight</span>
            <div className="sunlight">
              {sunSpans(plan.start, duration).map((span) => (
                <i key={span.from} className={span.kind} style={{ left: percent(span.from), width: percent(span.to - span.from) }} />
              ))}
            </div>
          </div>
          {LANES.map((lane) => (
            <div key={lane.id}>
              <span>{lane.name}</span>
              <div>
                {events.map((event, i) => laneOf(event) === lane.id && (
                  <i key={i} className={lane.id} style={{ left: percent(event.at) }} title={`${clock(event.at)} ${describeEvent(event)}`} />
                ))}
              </div>
            </div>
          ))}
          <div className="hours">
            <span />
            <div>{[0, 1, 2, 3].map((third) => (third * duration) / 3).map((time) => <small key={time} style={{ left: percent(time) }}>{clock(time).slice(0, 5)}</small>)}</div>
          </div>
        </div>
        <form onSubmit={add}>
          <label className="kind">
            <span>What happens</span>
            <select value={choice} onChange={(e) => setChoice(Number(e.target.value))}>
              {CHOICES.map((option, i) => <option key={i} value={i}>{describeEvent({ at: 0, ...option })}</option>)}
            </select>
          </label>
          <label>
            <span>At minute</span>
            <input type="number" min="0" max={duration / 60 - 1} step="any" value={minute} onChange={(e) => setMinute(e.target.value)} />
          </label>
          <button className="button" disabled={!canAdd}>Add to plan</button>
        </form>
        <div className="scroll">
          <table>
            <thead><tr><th scope="col">Time</th><th scope="col">What happens</th><th scope="col"><span className="hidden">Remove</span></th></tr></thead>
            <tbody>
              {events.map((event, i) => (
                <tr key={i}>
                  <td>{clock(event.at)}</td>
                  <th scope="row"><span><i className={laneOf(event)} />{describeEvent(event)}</span></th>
                  <td>
                    <button className="text-button" aria-label={`Remove ${describeEvent(event)} at ${clock(event.at)}`}
                      onClick={() => change({ events: plan.events.filter((_, other) => other !== i) })}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {events.length === 0 && <p className="empty">Nothing planned. The satellite will just fly quietly.</p>}
        </div>
      </section>
    </main>
  )
}
