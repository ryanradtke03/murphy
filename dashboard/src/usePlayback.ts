// The replay clock: moves through a mission at any speed, or jumps to any second.

import { useEffect, useState } from 'react'

export const SPEEDS = [1, 10, 60]

export function usePlayback(openAt: number, start: number, end: number) {
  const [time, setTime] = useState(openAt)
  const [playing, setPlaying] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [speed, setSpeed] = useState(10)
  const running = playing && time < end

  useEffect(() => {
    if (!running) return
    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      const step = ((now - last) / 1000) * speed
      last = now
      setTime((t) => Math.min(end, t + step))
    }, 50)
    return () => clearInterval(timer)
  }, [running, speed, end])

  return {
    time,
    running,
    speed,
    setSpeed,
    seek: (t: number) => setTime(Math.min(end, Math.max(start, t))),
    toggle: () => {
      if (time >= end) {
        setTime(start) // play again from the start
        setPlaying(true)
      } else {
        setPlaying(!playing)
      }
    },
  }
}

export type Playback = ReturnType<typeof usePlayback>
