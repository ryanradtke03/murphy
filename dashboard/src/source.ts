// Where missions come from and where commands go. This is the only file that
// knows the data is a recording. The live backend (step 8) replaces what's in here.

import type { Telemetry } from './telemetry'

export interface Mission {
  id: string
  name: string
  about: string
  startAt: number // the second to open on
  duration: number // seconds
  commands: SentCommand[] // sent while the mission was being recorded
  reports: Telemetry[]
}

export interface SentCommand {
  action: string
  sent: number // mission time in seconds
  answered: number | null // null if no reply ever came
  result: string | null // 'done', 'refused' or 'maybe_done'
}

export const MISSIONS = [
  { id: 'stuck-sensor', name: 'Stuck battery sensor' },
  { id: 'low-battery', name: 'Low battery start' },
  { id: 'normal', name: 'Normal orbit' },
]

export async function loadMission(id: string): Promise<Mission> {
  const response = await fetch(`${import.meta.env.BASE_URL}missions/${id}.json`)
  if (!response.ok) throw new Error(`Could not load mission "${id}" (${response.status})`)
  const file = await response.json()

  // The file holds one list per field. Turn that back into one object per report.
  const columns = file.telemetry as Record<keyof Telemetry, number[]>
  const fields = Object.keys(columns) as (keyof Telemetry)[]
  const reports = columns.time.map(
    (_, i) => Object.fromEntries(fields.map((field) => [field, columns[field][i]])) as unknown as Telemetry,
  )
  return {
    id: file.id,
    name: file.name,
    about: file.about,
    startAt: file.start_at,
    duration: file.duration,
    commands: file.commands,
    reports,
  }
}

/** What the ground can ask for. Names match Action in src/murphy/link/commands.py. */
export const ACTIONS: Record<string, string> = {
  take_photo: 'Take photo',
  fire_thruster: 'Fire thruster',
  reboot: 'Reboot',
}

/** Commands can only reach a live satellite, and a recording is not one. */
export const CAN_SEND = false
