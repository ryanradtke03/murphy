import { SPEEDS, type Playback } from '../usePlayback'
import { Choice } from './Choice'

/** Play, pause and speed. The rest of the row is up to the screen. */
export function Player({ playback, atEnd, children }: { playback: Playback; atEnd: boolean; children: React.ReactNode }) {
  return (
    <div className="player">
      <button className="main-button" onClick={playback.toggle}>
        {playback.running ? 'Pause' : atEnd ? 'Restart' : 'Play'}
      </button>
      <Choice label="Replay speed" value={playback.speed} onPick={playback.setSpeed}
        options={SPEEDS.map((speed) => ({ value: speed, text: `${speed}x` }))} />
      {children}
    </div>
  )
}
