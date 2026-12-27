import type { Alert } from '../alerts'
import { clock } from '../telemetry'

const ICONS = { info: 'i', warning: '!', critical: '!!' }

export function Alerts({ alerts, onSeek }: { alerts: Alert[]; onSeek: (time: number) => void }) {
  return (
    <section>
      <h2>Alerts</h2>
      {alerts.length === 0 && <p className="empty">Nothing so far. The satellite looks healthy.</p>}
      <ul>
        {alerts.toReversed().map((alert) => (
          <li key={`${alert.time} ${alert.title}`} className={`alert ${alert.level}`}>
            <i aria-label={alert.level}>{ICONS[alert.level]}</i>
            <div>
              <b>{alert.title}</b>
              <p>{alert.detail}</p>
            </div>
            <button className="time" title="Jump to this moment" onClick={() => onSeek(alert.time)}>
              {clock(alert.time)}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
