// A mission plan: what the ground asks for, and everything that goes wrong.
// Names match scripts/record.py, which turns a plan into a real flight.

export interface PlanEvent {
  at: number // seconds into the mission
  do: 'send' | 'drop' | 'delay' | 'duplicate' | 'corrupt' | 'stick' | 'skew' | 'reboot' | 'cut_power'
  what?: string // the command, the radio link or the sensor
  amount?: number // seconds late, or how wrong a sensor reads
}

export interface Plan {
  seed: number // also decides the sensor noise
  battery: number // percent
  start: number // seconds into the orbit
  events: PlanEvent[]
}

export const COMMAND_NAMES: Record<string, string> = {
  take_photo: 'Take photo',
  fire_thruster: 'Fire thruster',
  reboot: 'Reboot',
}

const PACKETS: Record<string, string> = { uplink: 'command', downlink: 'message down' }

const SENSOR_NAMES: Record<string, string> = {
  battery_a: 'Battery sensor A',
  battery_b: 'Battery sensor B',
  temperature_a: 'Temperature sensor A',
  temperature_b: 'Temperature sensor B',
}

export type Lane = 'command' | 'radio' | 'satellite'

export function laneOf(event: PlanEvent): Lane {
  if (event.do === 'send') return 'command'
  return event.what === 'uplink' || event.what === 'downlink' ? 'radio' : 'satellite'
}

export function describeEvent({ do: kind, what = '', amount = 0 }: PlanEvent): string {
  const packet = `the next ${PACKETS[what]}`
  switch (kind) {
    case 'send':
      return COMMAND_NAMES[what] ?? what
    case 'drop':
      return `Lose ${packet}`
    case 'delay':
      return `Delay ${packet} by ${amount} s`
    case 'duplicate':
      return `Repeat ${packet} after ${amount} s`
    case 'corrupt':
      return `Damage ${packet}`
    case 'stick':
      return `${SENSOR_NAMES[what]} gets stuck`
    case 'skew': {
      const wrong = `${amount > 0 ? '+' : ''}${amount.toFixed(2)}`
      return `${SENSOR_NAMES[what]} reads wrong by ${wrong} ${what.startsWith('battery') ? 'V' : '°C'}`
    }
    case 'reboot':
      return 'Satellite reboots by itself'
    case 'cut_power':
      return 'Power cuts out during the next command'
  }
}

const DID: Record<string, string> = {
  take_photo: 'took a photo',
  fire_thruster: 'fired the thruster',
  reboot: 'rebooted',
}

/** Murphy's short notes (from rules.py) as a sentence. Anything new is shown as it is. */
export function explain(details: string): string {
  let match = details.match(/^ran (\w+) #(\d+) again$/)
  if (match) return `The satellite ${DID[match[1]]} a second time for command ${match[2]}.`
  match = details.match(/^ran (\w+), but no undamaged/)
  if (match) return `The satellite ${DID[match[1]]}, but that command never arrived undamaged.`
  match = details.match(/^ran (\w+) with a (\w+) sensor off by ([\d.]+)(V|C)$/)
  if (match) {
    const unit = match[4] === 'V' ? 'V' : '°C'
    return `The satellite ${DID[match[1]]} while a ${match[2]} sensor was wrong by ${match[3]} ${unit}.`
  }
  match = details.match(/^battery is really at ([\d.]+%)/)
  if (match) return `The battery was really at ${match[1]}, but the satellite was still in normal mode.`
  match = details.match(/^ignored #(\d+)$/)
  if (match) return `Command ${match[1]} never got an answer.`
  match = details.match(/^answered #(\d+)/)
  if (match) return `The satellite answered command ${match[1]}, which never arrived undamaged.`
  return `${details.charAt(0).toUpperCase()}${details.slice(1)}.`
}

export const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
