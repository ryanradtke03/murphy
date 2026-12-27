// The satellite going round the Earth, seen from above, with the sun on the left.

import { ORBIT_SECONDS } from '../telemetry'

const CENTER = 200
const EARTH = 132
const ORBIT = 150
const SHADOW_HALF_ANGLE = 70 // 35 of the 90 minutes are in shadow, which is 140 degrees

const point = (degrees: number, radius = ORBIT) => {
  const a = (degrees * Math.PI) / 180
  return [CENTER + radius * Math.cos(a), CENTER + radius * Math.sin(a)]
}
const arc = (from: number, to: number, large: 0 | 1) =>
  `M${point(from).join(' ')}A${ORBIT} ${ORBIT} 0 ${large} 1 ${point(to).join(' ')}`

export function Orbit({ time, sunlit, safe }: { time: number; sunlit: boolean; safe: boolean }) {
  // Every orbit starts at the moment the satellite comes out of shadow.
  const angle = SHADOW_HALF_ANGLE + (360 * (time % ORBIT_SECONDS)) / ORBIT_SECONDS
  const [x, y] = point(angle)

  return (
    <svg
      className="orbit"
      viewBox="0 0 400 400"
      role="img"
      aria-label={`The satellite is in ${sunlit ? 'sunlight' : "the Earth's shadow"}`}
    >
      <defs>
        <linearGradient id="earth">
          <stop offset="0.1" stopColor="#4f8dff" />
          <stop offset="0.5" stopColor="#1f49c8" />
          <stop offset="0.66" stopColor="#101c4a" />
        </linearGradient>
        <linearGradient id="shadow">
          <stop offset="0" stopColor="#04070f" />
          <stop offset="1" stopColor="#04070f" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="glow">
          <stop offset="0.3" stopColor="#ffd76a" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffd76a" stopOpacity="0" />
        </radialGradient>
        <clipPath id="globe">
          <circle cx={CENTER} cy={CENTER} r={EARTH} />
        </clipPath>
      </defs>

      <circle cx="0" cy={CENTER} r="78" fill="url(#glow)" />
      <circle cx="-8" cy={CENTER} r="30" fill="#ffd76a" />
      <rect x={CENTER} y={CENTER - EARTH} width="200" height={2 * EARTH} fill="url(#shadow)" />

      <circle cx={CENTER} cy={CENTER} r={EARTH} fill="url(#earth)" />
      <g clipPath="url(#globe)" fill="none" stroke="#fff" strokeOpacity="0.16" strokeWidth="9" strokeLinecap="round">
        <path d="M70 150q50-26 104-8t96-10M96 246q44 20 92 4t112 10M136 96q40-16 84-2M110 290q60 16 110-2M150 196q34-12 66 0" />
      </g>

      <path className="arc-sun" d={arc(SHADOW_HALF_ANGLE, 360 - SHADOW_HALF_ANGLE, 1)} />
      <path className="arc-shadow" d={arc(-SHADOW_HALF_ANGLE, SHADOW_HALF_ANGLE, 0)} />

      <g transform={`translate(${x} ${y}) rotate(${angle})`} className={safe ? 'sat safe' : 'sat'}>
        <circle r="24" />
        <path d="M-5-19h10v11h-10zM-5 8h10v11h-10z" fill={sunlit ? '#9db4ff' : '#4a5a99'} />
        <rect x="-7" y="-7" width="14" height="14" rx="2" fill={sunlit ? '#fff' : '#9aa4c9'} />
      </g>

      <text x="8" y="262">Sun</text>
      <text x="392" y="318" textAnchor="end">Shadow</text>
    </svg>
  )
}
