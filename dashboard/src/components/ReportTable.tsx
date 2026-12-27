import { SAFE, batteryA, batteryB, clock, solarWatts, temperatureA, temperatureB, type Telemetry } from '../telemetry'

/** The same numbers as the charts, one row a minute, newest first. */
export function ReportTable({ reports, index }: { reports: Telemetry[]; index: number }) {
  const rows = reports.slice(0, index + 1).filter((report) => report.time % 60 === 0).reverse()
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr><th>Time</th><th>Report</th><th>Battery A</th><th>Battery B</th><th>Solar</th><th>Temp A</th><th>Temp B</th><th>Mode</th></tr>
        </thead>
        <tbody>
          {rows.map((report) => (
            <tr key={report.time}>
              <td>{clock(report.time)}</td>
              <td>{report.sequence}</td>
              <td>{(report.battery_a_mv / 1000).toFixed(2)} V ({batteryA(report).toFixed(0)}%)</td>
              <td>{(report.battery_b_mv / 1000).toFixed(2)} V ({batteryB(report).toFixed(0)}%)</td>
              <td>{solarWatts(report).toFixed(2)} W</td>
              <td>{temperatureA(report).toFixed(1)}°C</td>
              <td>{temperatureB(report).toFixed(1)}°C</td>
              <td>{report.mode === SAFE ? 'Safe' : 'Normal'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
