export type State = 'ok' | 'warning' | 'info' | 'off'

/** Each state has its own shape as well as its own colour, so colour is never the only signal. */
export function Icon({ state, size = 14 }: { state: State; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      {state === 'ok' && <circle cx="8" cy="8" r="6" fill="var(--ok)" />}
      {state === 'warning' && <path d="M8 1.5 15 14H1z" fill="var(--warning)" />}
      {state === 'info' && <rect x="2.5" y="2.5" width="11" height="11" fill="var(--accent)" />}
      {state === 'off' && <circle cx="8" cy="8" r="5.5" fill="none" stroke="var(--soft)" strokeWidth="2" />}
    </svg>
  )
}
