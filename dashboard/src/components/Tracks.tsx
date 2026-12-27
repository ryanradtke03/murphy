// The scrolling timeline: every reading on one time axis, with the newest second at the right edge.

import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  BATTERY_GAP_LIMIT_MV,
  ORBIT_SECONDS,
  battery,
  batteryA,
  batteryB,
  batteryGap,
  clock,
  latestAt,
  solarWatts,
  temperatureA,
  temperatureB,
  type Telemetry,
} from '../telemetry'
import { fitRange, linePath, type Range, type Span, type TimelineEvent } from '../track'
import type { Playback } from '../usePlayback'
import { Choice } from './Choice'
import { Icon } from './Icon'
import { Player } from './Player'

interface Line {
  name: string
  color: string
  value: (report: Telemetry) => number
}

interface Chart {
  id: string
  name: string
  unit: string
  digits: number
  headline: (report: Telemetry) => number
  lines: Line[]
  step: number // the scale grows in steps of this
  limits: Range // and never goes past these, however broken a sensor is
  warnAt?: number
}

const CHARTS: Chart[] = [
  {
    id: 'battery', name: 'Battery', unit: '%', digits: 0, headline: battery, step: 10, limits: [0, 110],
    lines: [
      { name: 'B', color: 'var(--sensor-b)', value: batteryB },
      { name: 'A', color: 'var(--sensor-a)', value: batteryA },
    ],
  },
  {
    id: 'gap', name: 'Battery sensor gap', unit: 'mV', digits: 0, headline: batteryGap, step: 150, limits: [0, 900],
    lines: [{ name: '', color: 'var(--warning)', value: batteryGap }], warnAt: BATTERY_GAP_LIMIT_MV,
  },
  {
    id: 'solar', name: 'Solar power', unit: 'W', digits: 1, headline: solarWatts, step: 5, limits: [0, 15],
    lines: [{ name: '', color: 'var(--sun)', value: solarWatts }],
  },
  {
    id: 'temperature', name: 'Temperature', unit: '°C', digits: 1, headline: temperatureA, step: 10, limits: [-40, 80],
    lines: [
      { name: 'B', color: 'var(--sensor-b)', value: temperatureB },
      { name: 'A', color: 'var(--sensor-a)', value: temperatureA },
    ],
  },
]

const ROWS = [
  ['sun', 'Sunlight'],
  ['mode', 'Mode'],
  ...CHARTS.map(({ id, name }) => [id, name]),
  ['alerts', 'Alerts'],
  ['commands', 'Commands'],
]

const ZOOMS = [
  { value: 300, text: '5 min' },
  { value: 900, text: '15 min' },
  { value: 1800, text: '30 min' },
  { value: ORBIT_SECONDS, text: 'One orbit' },
]
const TICK_GAPS = [60, 120, 300, 600, 900, 1800, 3600]
const DRAG_STARTS = 4 // pixels

interface Props {
  reports: Telemetry[]
  duration: number
  playback: Playback
  suns: Span[]
  modes: Span[]
  events: TimelineEvent[]
  pin: number | null // a moment picked to look at, or null to read the newest
  onPin: (time: number | null) => void
}

export function Tracks({ reports, duration, playback, suns, modes, events, pin, onPin }: Props) {
  const now = playback.time
  const scroller = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null)
  const centreOn = useRef<number | null>(null) // a moment to scroll to after the next draw
  const [width, setWidth] = useState(1000) // pixels of timeline in view
  const [zoom, setZoom] = useState(1800) // seconds in view
  const [left, setLeft] = useState(0) // pixels scrolled
  const [following, setFollowing] = useState(true)
  const [hover, setHover] = useState<number | null>(null)
  const [hidden, setHidden] = useState<string[]>([])
  const [choosing, setChoosing] = useState(false)
  const scale = width / zoom // pixels per second

  const charts = useMemo(
    () =>
      CHARTS.map((chart) => {
        const range = fitRange(reports, chart.lines.map((line) => line.value), chart.step, chart.limits)
        const [low, high] = range
        return {
          ...chart,
          ticks: [high, (low + high) / 2, low],
          place: (value: number) => `${100 - (100 * (value - low)) / (high - low)}%`,
          lines: chart.lines.map((line) => ({ ...line, path: linePath(reports, line.value, range) })),
        }
      }),
    [reports],
  )

  useLayoutEffect(() => {
    const element = scroller.current!
    const observer = new ResizeObserver(() => element.clientWidth && setWidth(element.clientWidth))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const show = (time: number) => {
    centreOn.current = time
    setFollowing(false)
  }

  // Picking a moment that is out of view, such as from the event list, scrolls to it.
  useLayoutEffect(() => {
    const { scrollLeft, clientWidth } = scroller.current!
    if (pin !== null && (pin * scale < scrollLeft || pin * scale > scrollLeft + clientWidth)) centreOn.current = pin
  }, [pin]) // only when the pick changes, not on every scroll

  useLayoutEffect(() => {
    const element = scroller.current!
    if (centreOn.current !== null) {
      element.scrollLeft = centreOn.current * scale - width / 2
      centreOn.current = null
      setFollowing(false)
    } else if (following && pin === null) {
      element.scrollLeft = element.scrollWidth
    }
  })

  const onScroll = () => {
    const element = scroller.current!
    setLeft(element.scrollLeft)
    // Scrolling back stops following. Reaching the right edge starts it again.
    if (pin === null) setFollowing(element.scrollLeft + element.clientWidth >= element.scrollWidth - 6)
  }

  const timeUnder = (clientX: number) => {
    const element = scroller.current!
    const x = clientX - element.getBoundingClientRect().left + element.scrollLeft
    return Math.min(now, Math.max(reports[0].time, x / scale))
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return setHover(timeUnder(e.clientX))
    const moved = e.clientX - drag.current.x
    if (e.pointerType !== 'mouse' || (!drag.current.moved && Math.abs(moved) < DRAG_STARTS)) return
    drag.current.moved = true
    setFollowing(false)
    setHover(null)
    scroller.current!.scrollLeft = drag.current.from - moved
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const clicked = drag.current && !drag.current.moved && !(e.target as Element).closest('button')
    drag.current = null
    if (clicked) onPin(timeUnder(e.clientX))
  }

  const pickZoom = (seconds: number) => {
    if (!live) centreOn.current = pin ?? Math.min(now, (left + width / 2) / scale)
    setZoom(seconds)
  }

  const live = following && pin === null
  const reading = hover ?? pin
  const readAt = Math.floor(reading ?? now)
  const report = reports[Math.max(0, latestAt(reports, readAt))]
  const spanAt = (spans: Span[]) => (spans.findLast((span) => span.from <= readAt) ?? spans[0]).text
  const count = (lane: string) => events.filter((event) => event.lane === lane && event.at <= readAt).length
  const shown = (id: string) => !hidden.includes(id)
  const px = (seconds: number) => `${seconds * scale}px`
  const tickGap = TICK_GAPS.find((gap) => gap * scale >= 90) ?? 5400
  const ticks = Array.from({ length: Math.ceil(now / tickGap) }, (_, i) => i * tickGap)
  const viewStart = Math.max(0, Math.min(left / scale, now - zoom))

  const spans = (list: Span[]) =>
    list.filter((span) => span.from < now).map((span) => (
      <div key={span.from} className={`span ${span.kind}`} style={{ left: px(span.from), width: px(Math.min(span.to, now) - span.from) }}>
        <span>{span.text}</span>
      </div>
    ))

  const marks = (lane: string) => {
    const seen = events.filter((event) => event.lane === lane && event.at <= now)
    return seen.map((event, i) => {
      // The label goes right of its marker, or left of it, or nowhere if neither side has room.
      const need = event.title.length * 8 + 40
      const before = (event.at - (seen[i - 1]?.at ?? 0)) * scale
      const after = ((seen[i + 1]?.at ?? now) - event.at) * scale
      const side = event.major && event.at * scale > need ? 'left' : after > need ? 'right' : before > need * 2 ? 'left' : 'none'
      return (
        <button key={`${event.at} ${event.title}`} className={`mark ${side} ${event.major ? 'major' : ''}`} style={{ left: px(event.at) }}
          title={event.title} aria-label={`${event.title} at ${clock(event.at)}`} onClick={() => onPin(event.at)}>
          <Icon state={event.state} />
          {side !== 'none' && <span>{event.title}</span>}
        </button>
      )
    })
  }

  const jump = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    onPin(null)
    show(Math.min(now, Math.max(0, ((e.clientX - box.left) / box.width) * duration)))
  }

  return (
    <section className="timeline" aria-label="Telemetry timeline">
      <div className="toolbar">
        <h2>Timeline</h2>
        <Choice label="Time shown" options={duration > ORBIT_SECONDS ? [...ZOOMS, { value: duration, text: 'Both' }] : ZOOMS} value={zoom} onPick={pickZoom} />
        <button className="button" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
          Tracks, {ROWS.length - hidden.length} of {ROWS.length}
        </button>
        <div className="toolbar-end">
          <span className="soft">
            {live ? 'New data scrolls in from the right' : `${clock(viewStart)} to ${clock(Math.min(now, viewStart + zoom))}`}
          </span>
          <button className={live ? 'button' : 'main-button'} aria-pressed={live}
            onClick={() => { onPin(null); setFollowing(true) }}>
            {live ? 'Following' : 'Jump to now'}
          </button>
        </div>
      </div>
      {choosing && (
        <div className="track-choices">
          {ROWS.map(([id, name]) => (
            <button key={id} className="button" aria-pressed={shown(id)}
              onClick={() => setHidden(shown(id) ? [...hidden, id] : hidden.filter((other) => other !== id))}>
              {name}
            </button>
          ))}
        </div>
      )}

      <div className="tracks">
        <div className="names">
          <div className={reading === null ? 'axis' : 'axis picked'}>{reading === null ? 'Now' : 'At'} {clock(readAt)}</div>
          {shown('sun') && <Name name="Sunlight" value={spanAt(suns)} />}
          {shown('mode') && <Name name="Mode" value={spanAt(modes)} />}
          {charts.filter(({ id }) => shown(id)).map((chart) => (
            <div key={chart.id} className="row chart">
              <span className="soft">{chart.name}</span>
              <b>{chart.headline(report).toFixed(chart.digits)}<small> {chart.unit}</small></b>
              <span className="legend">
                {chart.lines.toReversed().map((line) => line.name && (
                  <span key={line.name}><i style={{ background: line.color }} />{line.name} {line.value(report).toFixed(chart.digits)}</span>
                ))}
                {chart.warnAt && <span>{chart.headline(report) > chart.warnAt ? 'Over the limit' : `Limit is ${chart.warnAt}`}</span>}
              </span>
            </div>
          ))}
          {shown('alerts') && <Name name="Alerts" value={count('alerts')} />}
          {shown('commands') && <Name name="Commands" value={count('commands')} />}
        </div>

        <div className="scroller" ref={scroller} tabIndex={0} role="region"
          aria-label="Scrollable timeline. Use the arrow keys to move through time." onScroll={onScroll}
          onPointerDown={(e) => { drag.current = { x: e.clientX, from: scroller.current!.scrollLeft, moved: false } }}
          onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { drag.current = null }}
          onPointerLeave={() => { drag.current = null; setHover(null) }}>
          <div className="flown" style={{ width: px(now) }}>
            {suns.filter((span) => span.kind === 'shadow' && span.from < now).map((span) => (
              <div key={span.from} className="night" style={{ left: px(span.from), width: px(span.to - span.from) }} />
            ))}
            {ticks.map((tick) => <div key={tick} className="tick" style={{ left: px(tick) }}>{clock(tick).slice(0, 5)}</div>)}
            <div className="axis" />
            {shown('sun') && <div className="row">{spans(suns)}</div>}
            {shown('mode') && <div className="row">{spans(modes)}</div>}
            {charts.filter(({ id }) => shown(id)).map((chart) => (
              <div key={chart.id} className="row chart">
                <div className="plot">
                  {chart.ticks.map((tick) => <span key={tick} className="grid" style={{ top: chart.place(tick) }} />)}
                  {chart.warnAt && <span className="grid limit" style={{ top: chart.place(chart.warnAt) }} />}
                  <svg viewBox={`0 0 ${duration} 100`} preserveAspectRatio="none" style={{ width: px(duration) }} aria-hidden="true">
                    {chart.lines.map((line) => <path key={line.name} d={line.path} style={{ stroke: line.color }} />)}
                  </svg>
                </div>
              </div>
            ))}
            {shown('alerts') && <div className="row">{marks('alerts')}</div>}
            {shown('commands') && <div className="row">{marks('commands')}</div>}
            {events.filter((event) => event.major && event.at <= now).map((event) => (
              <div key={event.at} className="broken-at" style={{ left: px(event.at) }} />
            ))}
            {reading !== null && <div className="cursor" style={{ left: px(reading) }} />}
            <div className="edge" />
          </div>
        </div>

        <div className="scales" aria-hidden="true">
          <div className="axis" />
          {shown('sun') && <div className="row" />}
          {shown('mode') && <div className="row" />}
          {charts.filter(({ id }) => shown(id)).map((chart) => (
            <div key={chart.id} className="row chart">
              <div className="plot">
                {chart.ticks.map((tick) => <span key={tick} style={{ top: chart.place(tick) }}>{tick}</span>)}
              </div>
            </div>
          ))}
          {shown('alerts') && <div className="row" />}
          {shown('commands') && <div className="row" />}
        </div>
      </div>

      <Player playback={playback} atEnd={now >= duration}>
        <div className="overview" onPointerDown={jump} onPointerMove={(e) => e.buttons && jump(e)}>
          {suns.filter((span) => span.kind === 'shadow').map((span) => (
            <div key={span.from} className="night" style={{ left: percent(span.from, duration), width: percent(span.to - span.from, duration) }} />
          ))}
          <svg viewBox={`0 0 ${duration} 100`} preserveAspectRatio="none" role="img" aria-label="Whole mission, with the part you are viewing outlined">
            <path d={charts[0].lines[0].path} />
          </svg>
          {events.filter((event) => event.at <= now).map((event) => (
            <i key={`${event.at} ${event.title}`} className={event.state} style={{ left: percent(event.at, duration) }} />
          ))}
          <div className="ahead" style={{ left: percent(now, duration) }} />
          <div className="view" style={{ left: percent(viewStart, duration), width: percent(Math.min(zoom, now), duration) }} />
        </div>
      </Player>
    </section>
  )
}

const percent = (part: number, whole: number) => `${(100 * part) / whole}%`

function Name({ name, value }: { name: string; value: string | number }) {
  return (
    <div className="row">
      <span className="soft">{name}</span>
      <span>{value}</span>
    </div>
  )
}
