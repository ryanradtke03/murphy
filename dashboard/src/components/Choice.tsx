interface Props<T> {
  label: string
  options: { value: T; text: string }[]
  value: T
  onPick: (value: T) => void
}

/** A row of buttons where exactly one is on. */
export function Choice<T extends string | number>({ label, options, value, onPick }: Props<T>) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} aria-pressed={option.value === value} onClick={() => onPick(option.value)}>
          {option.text}
        </button>
      ))}
    </div>
  )
}
