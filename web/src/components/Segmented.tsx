import { cn } from '@singscope/core'

type Option<T extends string> = { value: T; label: string }

type Props<T extends string> = {
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
  label: string
}

/** A row of buttons where exactly one is selected. */
export const Segmented = <T extends string>({ options, value, onChange, label }: Props<T>) => (
  <div className="inline-flex overflow-hidden rounded-lg border border-line" role="radiogroup" aria-label={label}>
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        role="radio"
        aria-checked={value === option.value}
        className={cn(
          'cursor-pointer px-3.5 py-2 text-sm transition-colors',
          value === option.value ? 'bg-selected text-white' : 'text-fg hover:bg-surface',
        )}
        onClick={() => option.value !== value && onChange(option.value)}
      >
        {option.label}
      </button>
    ))}
  </div>
)
