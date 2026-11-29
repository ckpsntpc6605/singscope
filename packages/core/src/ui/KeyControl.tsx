import { Button } from './Button'

type Props = {
  semitones: number
  onChange: (semitones: number) => void
  max?: number
}

/** − / + buttons for the key, in semitones. */
export const KeyControl = ({ semitones, onChange, max = 12 }: Props) => {
  const change = (next: number) => onChange(Math.max(-max, Math.min(max, next)))

  return (
    <div className="inline-flex items-center gap-1.5" role="group" aria-label="升降 key">
      <span className="text-sm text-muted">Key</span>
      <Button className="w-9 px-0" onClick={() => change(semitones - 1)} disabled={semitones <= -max} aria-label="降半音">
        −
      </Button>
      <output className="min-w-8 text-center font-semibold tabular-nums">{semitones > 0 ? `+${semitones}` : semitones}</output>
      <Button className="w-9 px-0" onClick={() => change(semitones + 1)} disabled={semitones >= max} aria-label="升半音">
        +
      </Button>
      {semitones !== 0 && (
        <Button variant="link" onClick={() => change(0)}>
          還原
        </Button>
      )}
    </div>
  )
}
