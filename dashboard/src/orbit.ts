// Where the satellite would be over the Earth. The simulator only knows the orbit's timing
// (90 minutes, sunlight first), so this is an invented path that fits that timing.
// Times here are seconds into the orbit, not into the mission.

import { ORBIT_SECONDS, SUN_SECONDS } from './telemetry'

export type Place = [latitude: number, longitude: number]

export const TILT = 51.6 // how far north and south the orbit reaches, in degrees
export const LOS_ANGELES: Place = [34.05, -118.25]
const REACH = 16.7 // degrees of ground that can see the satellite from 281 km up
const SUN_LATITUDE = -23.3 // late December
const MIDNIGHT_LONGITUDE = -133.5 // puts a pass over Los Angeles late in the first orbit
const MID_SHADOW = (SUN_SECONDS + ORBIT_SECONDS) / 2
const DAY_SECONDS = 86400
const TRACK_STEP = 20 // seconds between points on the map

const { sin, cos, tan, asin, acos, atan, atan2 } = Math
const RAD = Math.PI / 180
const wrap = (longitude: number) => ((((longitude + 180) % 360) + 360) % 360) - 180

const earthTurned = (time: number) => ((time - MID_SHADOW) * 360) / DAY_SECONDS
// The middle of the shadow has to be on the side of the Earth facing away from the sun.
const angleAt = (time: number) =>
  asin(sin(-SUN_LATITUDE * RAD) / sin(TILT * RAD)) + ((time - MID_SHADOW) * 2 * Math.PI) / ORBIT_SECONDS
const eastward = (angle: number) => atan2(cos(TILT * RAD) * sin(angle), cos(angle)) / RAD

export function placeAt(time: number): Place {
  const angle = angleAt(time)
  const longitude = MIDNIGHT_LONGITUDE + eastward(angle) - eastward(angleAt(MID_SHADOW)) - earthTurned(time)
  return [asin(sin(TILT * RAD) * sin(angle)) / RAD, wrap(longitude)]
}

/** Which way it is heading on the map, in degrees clockwise from east. */
export function headingAt(time: number): number {
  const [latitude, longitude] = placeAt(time)
  const [nextLatitude, nextLongitude] = placeAt(time + 5)
  return atan2(latitude - nextLatitude, wrap(nextLongitude - longitude)) / RAD
}

/** The path over the ground, as an SVG path. It breaks where it leaves one edge of the map. */
export function groundTrack(from: number, to: number): string {
  let path = ''
  let last: number | null = null
  for (let time = from; time <= to; time += TRACK_STEP) {
    const [latitude, longitude] = placeAt(time)
    const jumped = last === null || Math.abs(longitude - last) > 180
    path += `${jumped ? 'M' : 'L'}${longitude.toFixed(1)} ${(-latitude).toFixed(1)}`
    last = longitude
  }
  return path
}

/** The ground that can see the satellite. Drawn three times, so it can cross the map's edge. */
export function reachOutline([latitude, longitude]: Place): string {
  const points: Place[] = []
  const [lat, size] = [latitude * RAD, REACH * RAD]
  for (let bearing = 0; bearing < 360; bearing += 10) {
    const b = bearing * RAD
    const y = asin(sin(lat) * cos(size) + cos(lat) * sin(size) * cos(b))
    const x = atan2(sin(b) * sin(size) * cos(lat), cos(size) - sin(lat) * sin(y))
    points.push([y / RAD, longitude + x / RAD])
  }
  return [-360, 0, 360]
    .map((shift) => `M${points.map(([y, x]) => `${(x + shift).toFixed(1)} ${(-y).toFixed(1)}`).join('L')}Z`)
    .join('')
}

/** The dark half of the Earth, as an SVG path. In late December that includes the North Pole. */
export function nightOutline(time: number): string {
  const sunLongitude = wrap(MIDNIGHT_LONGITUDE + 180 - earthTurned(time))
  let path = 'M-180 -90'
  for (let x = -180; x <= 180; x += 4) {
    const latitude = atan(-cos((x - sunLongitude) * RAD) / tan(SUN_LATITUDE * RAD)) / RAD
    path += `L${x} ${(-latitude).toFixed(1)}`
  }
  return `${path}L180 -90Z`
}

function degreesApart([a, b]: Place, [c, d]: Place): number {
  const cosine = sin(a * RAD) * sin(c * RAD) + cos(a * RAD) * cos(c * RAD) * cos((b - d) * RAD)
  return acos(Math.min(1, cosine)) / RAD
}

export const inReach = (time: number, place: Place) => degreesApart(placeAt(time), place) < REACH

/** Every stretch of time when a place on the ground could talk to the satellite. */
export function findPasses(place: Place, from: number, to: number): { from: number; to: number }[] {
  const passes: { from: number; to: number }[] = []
  let open = false
  for (let time = from; time <= to; time += 5) {
    const near = inReach(time, place)
    if (near && !open) passes.push({ from: time, to: time })
    else if (near) passes[passes.length - 1].to = time
    open = near
  }
  return passes
}
