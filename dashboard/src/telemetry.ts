// What one report from the satellite looks like. Names and units match
// src/murphy/link/telemetry.py, so nothing has to be translated on the way in.

export const SAFE = 1

export interface Telemetry {
  sequence: number // goes up by 1 each time, so a gap means a lost report
  time: number // seconds since the mission started
  battery_a_mv: number
  battery_b_mv: number
  solar_mw: number
  temperature_a_centi_c: number
  temperature_b_centi_c: number
  mode: number // 0 normal, 1 safe
}

export const ORBIT_SECONDS = 90 * 60
export const MISSION_SECONDS = 2 * ORBIT_SECONDS // the same as FLIGHT_SECONDS in scripts/record.py
export const SUN_SECONDS = 55 * 60 // sunlight comes first in every orbit, then shadow
export const BATTERY_GAP_LIMIT_MV = 100 // the same limits the satellite uses
export const TEMPERATURE_GAP_LIMIT_C = 3
export const SILENT_AFTER = 3 // seconds without a report before saying so

const BATTERY_EMPTY_MV = 6000
const BATTERY_FULL_MV = 8400

/** The satellite only sends volts. Working out the percentage is the ground's job. */
const percentFull = (mv: number) => (100 * (mv - BATTERY_EMPTY_MV)) / (BATTERY_FULL_MV - BATTERY_EMPTY_MV)

export const batteryA = (report: Telemetry) => percentFull(report.battery_a_mv)
export const batteryB = (report: Telemetry) => percentFull(report.battery_b_mv)

/** The satellite trusts whichever sensor reads lower, so the ground does too. */
export const battery = (report: Telemetry) => Math.min(batteryA(report), batteryB(report))

export const solarWatts = (report: Telemetry) => report.solar_mw / 1000
export const temperatureA = (report: Telemetry) => report.temperature_a_centi_c / 100
export const temperatureB = (report: Telemetry) => report.temperature_b_centi_c / 100

export const batteryGap = (report: Telemetry) => Math.abs(report.battery_a_mv - report.battery_b_mv)
export const temperatureGap = (report: Telemetry) => Math.abs(temperatureA(report) - temperatureB(report))

/** Position of the newest report the ground had at this second, or -1 before the first. */
export function latestAt(reports: Telemetry[], time: number): number {
  let low = 0
  let high = reports.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (reports[middle].time <= time) low = middle + 1
    else high = middle
  }
  return low - 1
}

export function clock(seconds: number): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const s = Math.floor(seconds)
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`
}

/** Minutes and seconds, for a countdown. */
export const shortClock = (seconds: number) => clock(seconds).slice(3)
