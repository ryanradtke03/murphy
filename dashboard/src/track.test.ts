import { expect, test } from 'vitest'
import { describeEvent, explain } from './plan'
import type { Telemetry } from './telemetry'
import { linePath, modeSpans, sunSpans } from './track'

const report = (time: number, mode = 0) => ({ time, mode, solar_mw: 5000 }) as Telemetry

test('a mission that starts in shadow gets sunrise and the next shadow in the right place', () => {
  const spans = sunSpans(5000, 5400).map(({ from, to, kind }) => [from, to, kind])
  expect(spans).toEqual([[0, 400, 'shadow'], [400, 3700, 'sun'], [3700, 5400, 'shadow']])
})

test('a silence shows as no signal, but one lost report does not', () => {
  const spans = modeSpans([report(1), report(3), report(4), report(20, 1)], 21).map(({ from, to, kind }) => [from, to, kind])
  expect(spans).toEqual([[1, 5, 'normal'], [5, 20, 'silent'], [20, 21, 'safe']])
})

test('a line breaks where nothing was heard', () => {
  const reports = [report(10), report(20), report(50)]
  expect(linePath(reports, () => 5, [0, 10])).toBe('M10 50.0L20 50.0M50 50.0')
})

test("Murphy's notes and events read as plain sentences", () => {
  expect(explain('ran fire_thruster #7 again')).toBe('The satellite fired the thruster a second time for command 7.')
  expect(explain('something new')).toBe('Something new.')
  expect(describeEvent({ at: 0, do: 'skew', what: 'battery_b', amount: 9.08 })).toBe('Battery sensor B reads wrong by +9.08 V')
})
