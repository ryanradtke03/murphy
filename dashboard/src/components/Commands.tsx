import { useState } from 'react'
import { ACTIONS, CAN_SEND, type SentCommand } from '../source'
import { clock } from '../telemetry'

interface Entry {
  time: number
  name: string
  status: string
  detail: string
}

function describe({ action, sent, answered, result }: SentCommand, now: number): Entry {
  const entry = { time: sent, name: ACTIONS[action] ?? action }
  if (answered === null || answered > now) return { ...entry, status: 'waiting', detail: 'No reply yet.' }
  const reply = `Reply arrived at ${clock(answered)}.`
  if (result === 'refused') return { ...entry, status: 'refused', detail: `${reply} Not allowed in safe mode.` }
  if (result === 'maybe_done') {
    return { ...entry, status: 'maybe done', detail: `${reply} A reboot interrupted it, so it may not have finished.` }
  }
  return { ...entry, status: result ?? 'unknown', detail: reply }
}

export function Commands({ time, sent }: { time: number; sent: SentCommand[] }) {
  const [pressed, setPressed] = useState<Entry[]>([])

  const press = (name: string) =>
    setPressed([...pressed, { time, name, status: 'not sent', detail: 'You pressed this. Nothing is connected.' }])

  const log = [...sent.map((command) => describe(command, time)), ...pressed]
    .filter((entry) => entry.time <= time)
    .sort((a, b) => a.time - b.time)
    .reverse()

  return (
    <>
      <section>
        <h2>Commands</h2>
        {!CAN_SEND && (
          <p className="empty">Not connected yet. Pressing one adds it to the log, and nothing is sent.</p>
        )}
        <div className="commands">
          {Object.entries(ACTIONS).map(([id, name]) => (
            <button key={id} onClick={() => press(name)}>{name}</button>
          ))}
        </div>
      </section>
      <section>
        <h2>Command log</h2>
        {log.length === 0 && <p className="empty">No commands yet.</p>}
        <ul>
          {log.map((entry, i) => (
            <li key={log.length - i}>
              <div>
                <b>{entry.name}</b> <em className={entry.status.replace(' ', '-')}>{entry.status}</em>
                <p>{entry.detail}</p>
              </div>
              <span className="time">{clock(entry.time)}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
