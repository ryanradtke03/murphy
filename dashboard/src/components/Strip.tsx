// One measurement: its value now on the left, and its history on the right.

import { useMemo, type MouseEvent } from 'react'
import { clock, inSun, latestAt, type Telemetry } from '../telemetry'

const WIDTH = 1000 // drawing units, stretched to fit the page
const HEIGHT = 100
const EVERY = 10 // draw one report in ten, which is finer than the screen can show

export interface Series {
  name: string // empty when the strip has only one line
  color: string
  value: (report: Telemetry) => number
}

interface Props {
  name: string
  unit: string
  digits: number
  series: Series[]
  headline: (report: Telemetry) => number
  range: [number, number]
  ticks: number[]
  limit?: { value: number; label: string }
  note?: string
  reports: Telemetry[]
  duration: number
  time: number
  hover: number | null // a mission time, shared so every strip points at the same moment
  onHover: (time: number | null) => void
  onSeek: (time: number) => void
}

export function Strip(props: Props) {
  const { name, unit, digits, series, headline, range, ticks, limit, note } = props
  const { reports, duration, time, hover, onHover, onSeek } = props
  const x = (t: number) => (WIDTH * t) / duration
  const y = (v: number) => HEIGHT * (1 - (v - range[0]) / (range[1] - range[0]))
  const text = (v: number) => `${v.toFixed(digits)}${unit}`
  const percent = (part: number, whole: number) => `${(100 * part) / whole}%`

  const now = reports[latestAt(reports, time)]
  const hovered = hover === null ? undefined : reports[latestAt(reports, hover)]

  // Drawing the whole mission is slow, so only do it when the mission changes.
  const { lines, shadows } = useMemo(() => {
    const drawn = reports.filter((_, i) => i % EVERY === 0)
    const lines = series.map(({ value }) =>
      drawn.map((r, i) => `${i ? 'L' : 'M'}${x(r.time).toFixed(1)} ${y(value(r)).toFixed(1)}`).join(''),
    )
    const shadows: { from: number; to: number }[] = []
    drawn.forEach((report, i) => {
      if (inSun(report)) return
      const current = shadows.at(-1)
      if (current && i > 0 && !inSun(drawn[i - 1])) current.to = report.time
      else shadows.push({ from: report.time, to: report.time })
    })
    return { lines, shadows }
  }, [reports])

  const timeAt = (event: MouseEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    const across = (event.clientX - box.left) / box.width
    return Math.round(duration * Math.min(1, Math.max(0, across)))
  }
  const clipId = `so-far-${name.replace(' ', '-')}`

  return (
    <div className="strip">
      <div className="reading">
        <h3>{name}</h3>
        <strong>{text(headline(now))}</strong>
        {series.length > 1 && (
          <small>
            {series.map(({ name, color, value }) => (
              <span key={name}><i style={{ background: color }} />{name} {value(now).toFixed(digits)}</span>
            ))}
          </small>
        )}
        {note && <small>{note}</small>}
      </div>
      <div
        className="plot"
        onPointerMove={(e) => onHover(timeAt(e))}
        onPointerLeave={() => onHover(null)}
        onClick={(e) => onSeek(timeAt(e))}
      >
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
          <clipPath id={clipId}>
            <rect y={-HEIGHT} width={x(time)} height={3 * HEIGHT} />
          </clipPath>
          {shadows.map(({ from, to }) => (
            <rect key={from} className="night" x={x(from)} width={x(to - from)} height={HEIGHT} />
          ))}
          {ticks.map((tick) => (
            <line key={tick} className="grid" x2={WIDTH} y1={y(tick)} y2={y(tick)} />
          ))}
          {limit && <line className="limit" x2={WIDTH} y1={y(limit.value)} y2={y(limit.value)} />}
          {lines.map((line, i) => (
            <g key={series[i].name} stroke={series[i].color}>
              <path className="line later" d={line} />
              <path className="line" d={line} clipPath={`url(#${clipId})`} />
            </g>
          ))}
        </svg>
        {ticks.map((tick) => (
          <span key={tick} className="tick" style={{ top: percent(y(tick), HEIGHT) }}>{tick}</span>
        ))}
        {limit && <span className="limit-label" style={{ top: percent(y(limit.value), HEIGHT) }}>{limit.label}</span>}
        {series.map(({ name, color, value }) => (
          <span
            key={name}
            className="dot"
            style={{ left: percent(now.time, duration), top: percent(y(value(now)), HEIGHT), background: color }}
          />
        ))}
        {hover !== null && hovered && (
          <span className={hover > duration / 2 ? 'cross left' : 'cross'} style={{ left: percent(hover, duration) }}>
            <span>
              {series.map(({ name, color, value }) => (
                <b key={name}>{name && <i style={{ background: color }} />}{name} {text(value(hovered))} </b>
              ))}
              at {clock(hovered.time)}
            </span>
          </span>
        )}
      </div>
    </div>
  )
}
