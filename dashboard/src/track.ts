// Turns a mission into what the timeline draws: lines, coloured spans and events.

import { findAlerts } from './alerts'
import type { State } from './components/Icon'
import { COMMAND_NAMES, explain, sentence } from './plan'
import type { Mission, SentCommand } from './source'
import { ORBIT_SECONDS, SAFE, SILENT_AFTER, SUN_SECONDS, type Telemetry } from './telemetry'

export interface Span {
  from: number
  to: number
  text: string
  kind: 'sun' | 'shadow' | 'normal' | 'safe' | 'silent'
}

export interface TimelineEvent {
  at: number
  state: State
  title: string
  detail: string
  lane: 'alerts' | 'commands'
  major?: boolean // the one event a mission is remembered for: the rule that broke
}

const LINE_STEP = 10 // seconds between points: enough to see everything, light enough to scroll

/** Sunlight and shadow, worked out from where in the orbit the mission began. */
export function sunSpans(start: number, duration: number): Span[] {
  const spans: Span[] = []
  for (let from = 0; from < duration; ) {
    const inOrbit = (start + from) % ORBIT_SECONDS
    const sunny = inOrbit < SUN_SECONDS
    const to = Math.min(duration, from + (sunny ? SUN_SECONDS : ORBIT_SECONDS) - inOrbit)
    spans.push({ from, to, text: sunny ? 'Sunlight' : 'Shadow', kind: sunny ? 'sun' : 'shadow' })
    from = to
  }
  return spans
}

export function modeSpans(reports: Telemetry[], duration: number): Span[] {
  const spans: Span[] = []
  const add = (from: number, to: number, kind: Span['kind']) => {
    const last = spans.at(-1)
    if (last && last.kind === kind) last.to = to
    else spans.push({ from, to, kind, text: { normal: 'Normal', safe: 'Safe mode' }[kind as string] ?? 'No signal' })
  }
  reports.forEach((report, i) => {
    const next = reports[i + 1]?.time ?? duration
    const kind = report.mode === SAFE ? 'safe' : 'normal'
    if (next - report.time > SILENT_AFTER) {
      add(report.time, report.time + 1, kind)
      add(report.time + 1, next, 'silent')
    } else {
      add(report.time, next, kind)
    }
  })
  return spans
}

/** An SVG path for one reading, 100 units tall. It breaks wherever nothing was heard. */
export function linePath(reports: Telemetry[], value: (r: Telemetry) => number, [low, high]: Range): string {
  let path = ''
  let previous = -Infinity
  for (const report of reports) {
    if (report.time - previous < LINE_STEP) continue
    const y = 100 - (100 * (value(report) - low)) / (high - low)
    const joined = report.time - previous <= LINE_STEP + SILENT_AFTER
    path += `${joined ? 'L' : 'M'}${report.time} ${Math.min(100, Math.max(0, y)).toFixed(1)}`
    previous = report.time
  }
  return path
}

export type Range = [low: number, high: number]

/** A scale that fits the readings, in steps people like, and never goes past the limits. */
export function fitRange(reports: Telemetry[], values: ((r: Telemetry) => number)[], step: number, limits: Range): Range {
  let low = Infinity
  let high = -Infinity
  for (const report of reports) {
    for (const value of values) {
      low = Math.min(low, value(report))
      high = Math.max(high, value(report))
    }
  }
  const clamp = (n: number) => Math.min(limits[1], Math.max(limits[0], n))
  low = clamp(Math.floor(low / step) * step)
  high = clamp(Math.ceil(high / step) * step)
  if (high - low >= step * 2) return [low, high]
  return high + step <= limits[1] ? [low, high + step] : [low - step, high]
}

/** A command shows up when its reply does, because that is when the ground learns how it went. */
function describeCommand({ action, sent, answered, result }: SentCommand): TimelineEvent {
  const name = COMMAND_NAMES[action] ?? action
  const lane = 'commands'
  if (answered === null) {
    return { at: sent, state: 'off', title: `${name}: no reply`, detail: 'The ground never heard back.', lane }
  }
  const wait = answered - sent
  const reply = `Reply arrived after ${wait} ${wait === 1 ? 'second' : 'seconds'}.`
  if (result === 'refused') {
    return { at: answered, state: 'warning', title: `${name}: refused`, detail: `${reply} Not allowed in safe mode.`, lane }
  }
  if (result === 'maybe_done') {
    const detail = `${reply} A reboot interrupted it, so it may not have finished.`
    return { at: answered, state: 'info', title: `${name}: maybe done`, detail, lane }
  }
  return { at: answered, state: 'ok', title: `${name}: done`, detail: reply, lane }
}

/** Everything that happened, oldest first. */
export function missionEvents({ reports, commands, broken }: Mission): TimelineEvent[] {
  const events: TimelineEvent[] = [
    ...findAlerts(reports).map((alert) => ({
      at: alert.time,
      state: alert.level === 'info' ? ('info' as const) : ('warning' as const),
      title: alert.title,
      detail: alert.detail,
      lane: 'alerts' as const,
    })),
    ...commands.map(describeCommand),
  ]
  if (broken) {
    const detail = `${sentence(broken.rule)}. ${explain(broken.details)}`
    events.push({ at: broken.at, state: 'warning', title: 'Murphy caught a broken rule', detail, lane: 'alerts', major: true })
  }
  return events.sort((a, b) => a.at - b.at)
}
