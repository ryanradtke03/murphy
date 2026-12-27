// Where missions come from and where commands go. This is the only file that
// knows the data is a recording. The live backend (step 8) replaces what's in here.

import type { Plan, PlanEvent } from './plan'
import { MOST_ORBITS, type Telemetry } from './telemetry'

export interface Mission {
  id: string
  name: string
  startAt: number // the second to open on
  start: number // seconds into the orbit when the mission began
  duration: number // seconds
  broken: BrokenRule | null // what Murphy caught, if a rule broke
  commands: SentCommand[]
  reports: Telemetry[]
}

export interface BrokenRule {
  at: number
  rule: string
  details: string
}

export interface SentCommand {
  action: string
  sent: number // mission time in seconds
  answered: number | null // null if no reply ever came
  result: string | null // 'done', 'refused' or 'maybe_done'
}

export interface Results {
  missions: number
  rules: string[]
  versions: Version[] // the real flight software first, then one for each planted bug
}

export interface Version {
  bug: string | null
  description: string
  failures: Failure[]
}

export interface Failure {
  seed: number
  at: number
  rule: number // position in Results.rules
  details: string
  battery: number // percent at the start
  events: PlanEvent[] // the last few before the rule broke
}

export const RECORDINGS = [
  { id: 'stuck-sensor', name: 'Stuck battery sensor' },
  { id: 'low-battery', name: 'Low battery start' },
  { id: 'normal', name: 'Nothing goes wrong' },
]

/** Commands can only reach a live satellite, and a recording is not one. */
export const CAN_SEND = false

async function getFile(path: string) {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`)
  if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`)
  return response.json()
}

/** Ask the simulator behind the dev server. A built page on a plain web host has none. */
async function askSimulator(request: object) {
  const missing = new Error('This page has no simulator behind it. Run "npm run dev" in the dashboard folder to fly missions.')
  let response: Response
  try {
    response = await fetch(`${import.meta.env.BASE_URL}api/simulator`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
    })
  } catch {
    throw missing
  }
  if (!response.headers.get('content-type')?.includes('json')) throw missing
  const answer = await response.json()
  if (!response.ok) throw new Error(`The simulator could not do that. ${answer.error}`)
  return answer
}

// The file holds one list per field. Turn that back into one object per report.
function toReports(columns: Record<string, number[]>): Telemetry[] {
  const fields = Object.keys(columns)
  return (columns.time ?? []).map(
    (_, i) => Object.fromEntries(fields.map((field) => [field, columns[field][i]])) as unknown as Telemetry,
  )
}

export async function loadRecording(id: string): Promise<Mission> {
  const { start_at, telemetry, ...rest } = await getFile(`missions/${id}.json`)
  return { ...rest, startAt: start_at, reports: toReports(telemetry) }
}

export const loadResults = (): Promise<Results> => getFile('results.json')

/** Murphy's own plan for a mission number. */
export const loadPlan = (seed: number): Promise<Plan> => askSimulator({ plan: seed })

interface FlightOptions {
  orbits?: number
  bug?: string | null // a planted bug to put in the flight software
}

/** Fly a plan now. */
export async function flyMission(plan: Plan, name: string, { orbits = MOST_ORBITS, bug }: FlightOptions = {}): Promise<Mission> {
  const { telemetry, ...rest } = await askSimulator({ fly: plan, orbits, ...(bug && { bug }) })
  const reports = toReports(telemetry)
  if (reports.length === 0) throw new Error('No telemetry came down in that mission, so there is nothing to show.')
  // Open a mission that went wrong just before it does. Open any other at the start.
  const startAt = Math.max(reports[0].time, rest.broken ? rest.broken.at - 120 : 0)
  return { ...rest, id: `flown-${Date.now()}`, name, startAt, reports }
}
