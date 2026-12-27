import { expect, test } from 'vitest'
import { findAlerts } from './alerts'
import { latestAt, type Telemetry } from './telemetry'

const report = (sequence: number, changes: Partial<Telemetry> = {}): Telemetry => ({
  sequence,
  time: sequence,
  battery_a_mv: 8400,
  battery_b_mv: 8400,
  solar_mw: 9000,
  temperature_a_centi_c: 2000,
  temperature_b_centi_c: 2000,
  mode: 0,
  ...changes,
})
const titles = (reports: Telemetry[]) => findAlerts(reports).map((alert) => alert.title)

test('a healthy satellite raises nothing', () => {
  expect(titles([report(0), report(1), report(2)])).toEqual([])
})

test('a gap in the sequence numbers counts the lost reports', () => {
  expect(titles([report(0), report(4)])).toEqual(['Lost 3 reports'])
})

test('a sequence that restarts is a reboot, not lost reports', () => {
  expect(titles([report(50), report(0, { time: 61 })])).toEqual(['Back after a reboot'])
})

test('noise around the low battery level raises one alert, not many', () => {
  const low = { battery_a_mv: 6470 } // 19.6%
  const justAbove = { battery_a_mv: 6490, battery_b_mv: 6490 } // 20.4%
  const both = { battery_a_mv: 6470, battery_b_mv: 6470 }
  expect(titles([report(0, both), report(1, justAbove), report(2, { ...justAbove, ...low })])).toEqual(['Battery low'])
})

test('safe mode after a sensor disagreement blames the sensors', () => {
  const alerts = findAlerts([report(0), report(1, { battery_a_mv: 8200, mode: 1 })])
  expect(alerts.map((alert) => alert.title)).toEqual(['Battery sensors disagree', 'Entered safe mode'])
  expect(alerts[1].detail).toContain('cannot trust its sensors')
})

test('latestAt finds the newest report, even during a silence', () => {
  const reports = [report(1), report(2), report(12)]
  expect([0, 1, 7, 12, 99].map((time) => latestAt(reports, time))).toEqual([-1, 0, 1, 2, 2])
})
