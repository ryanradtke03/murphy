// Turns telemetry into alerts, using only what the ground was actually sent.

import { SAFE, battery, batteryA, batteryB, temperatureA, temperatureB, type Telemetry } from './telemetry'

export type Level = 'info' | 'warning' | 'critical'

export interface Alert {
  time: number
  level: Level
  title: string
  detail: string
}

// Each check has a second, easier level to clear it, so noise can't repeat an alert.
const LOW_BATTERY = 20
const RECOVERED_BATTERY = 30
const BATTERY_GAP_MV = 100 // the same limits the satellite uses
const TEMPERATURE_GAP_C = 3

export function findAlerts(reports: Telemetry[]): Alert[] {
  const alerts: Alert[] = []
  let batteryLow = false
  let batteryFault = false
  let temperatureFault = false
  let previous: Telemetry | undefined

  for (const report of reports) {
    const add = (level: Level, title: string, detail: string) =>
      alerts.push({ time: report.time, level, title, detail })
    const percent = `${battery(report).toFixed(0)}%`

    const batteryGap = Math.abs(report.battery_a_mv - report.battery_b_mv)
    if (!batteryFault && batteryGap > BATTERY_GAP_MV) {
      batteryFault = true
      const [a, b] = [batteryA(report).toFixed(0), batteryB(report).toFixed(0)]
      add('warning', 'Battery sensors disagree', `A reads ${a}% and B reads ${b}%, so one of them is wrong.`)
    } else if (batteryGap < BATTERY_GAP_MV / 2) {
      batteryFault = false
    }

    const temperatureGap = Math.abs(temperatureA(report) - temperatureB(report))
    if (!temperatureFault && temperatureGap > TEMPERATURE_GAP_C) {
      temperatureFault = true
      const [a, b] = [temperatureA(report).toFixed(1), temperatureB(report).toFixed(1)]
      add('warning', 'Temperature sensors disagree', `A reads ${a}°C and B reads ${b}°C, so one of them is wrong.`)
    } else if (temperatureGap < TEMPERATURE_GAP_C / 2) {
      temperatureFault = false
    }

    if (!batteryLow && battery(report) < LOW_BATTERY) {
      batteryLow = true
      add('critical', 'Battery low', `Reads ${percent}. Below ${LOW_BATTERY}% the satellite should be in safe mode.`)
    } else if (batteryLow && battery(report) > RECOVERED_BATTERY) {
      batteryLow = false
      add('info', 'Battery recovered', `Back up to ${percent}.`)
    }

    // The sequence number restarts at 0 after a reboot. Any other jump is lost reports.
    const rebooted = previous !== undefined && report.sequence < previous.sequence
    if (previous && rebooted) {
      const silence = report.time - previous.time - 1
      add('info', 'Back after a reboot', `Heard nothing for ${silence} seconds while it restarted.`)
    } else if (previous && report.sequence > previous.sequence + 1) {
      const lost = report.sequence - previous.sequence - 1
      add('warning', `Lost ${lost} ${lost === 1 ? 'report' : 'reports'}`, 'Sent by the satellite, but never arrived.')
    }

    const wasSafe = previous?.mode === SAFE && !rebooted
    const isSafe = report.mode === SAFE
    if (isSafe && !wasSafe) {
      let reason = `Battery reads ${percent} and the sensors agree, so the cause is not clear from here.`
      if (batteryLow) reason = 'Saving power until the battery recovers.'
      if (batteryFault || temperatureFault) reason = 'It cannot trust its sensors. A reboot only helps once they agree again.'
      add('warning', 'Entered safe mode', reason)
    } else if (!isSafe && wasSafe) {
      add('info', 'Back to normal mode', `Battery reads ${percent}.`)
    }

    previous = report
  }
  return alerts
}
