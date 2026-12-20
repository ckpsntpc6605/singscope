/** Pitch curve: one value every `hop` seconds. `null` means no singing. */
export type PitchCurve = {
  hop: number
  midi: (number | null)[]
}

/** A held note may wander this far (semitones) from its average and still count as one note. */
const NOTE_TOLERANCE = 0.6
/** Flatten only notes held at least this long (seconds). Shorter parts are slides between notes. */
const MIN_NOTE_SECONDS = 0.08
/** If a note's first and last quarter differ more than this (semitones), it is a slow slide: keep its shape. */
const MAX_NOTE_DRIFT = 0.4
/** Light smoothing on each side (seconds), so the step between two notes becomes a short slope. */
const SMOOTH_SECONDS = 0.02

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

/** Average each frame with its neighbors, without reaching across silence. */
const smooth = (midi: (number | null)[], radius: number) =>
  midi.map((value, i) => {
    if (value === null) return null
    let sum = value
    let count = 1
    for (let j = i - 1; j >= i - radius && midi[j] != null; j--, count++) sum += midi[j] as number
    for (let j = i + 1; j <= i + radius && midi[j] != null; j++, count++) sum += midi[j] as number
    return sum / count
  })

/**
 * Draw each held note as a flat line at its average pitch, so vibrato and small wobbles
 * do not shake the curve. Slides between notes keep their shape. Returns a new curve.
 */
export const flattenNotes = (curve: PitchCurve): PitchCurve => {
  const { hop, midi } = curve
  const minFrames = Math.max(1, Math.round(MIN_NOTE_SECONDS / hop))
  const flat = [...midi]
  let start = 0
  let sum = 0

  // Frames [start, end) are one note. Flatten it if it is long and level enough.
  const flush = (end: number) => {
    const length = end - start
    if (length < minFrames) return
    const edge = Math.max(1, Math.floor(length / 4))
    const head = mean(midi.slice(start, start + edge) as number[])
    const tail = mean(midi.slice(end - edge, end) as number[])
    if (Math.abs(head - tail) <= MAX_NOTE_DRIFT) flat.fill(sum / length, start, end)
  }

  for (let i = 0; i < midi.length; i++) {
    const value = midi[i]
    const length = i - start
    if (value !== null && length > 0 && Math.abs(value - sum / length) <= NOTE_TOLERANCE) {
      sum += value
      continue
    }
    flush(i)
    start = value === null ? i + 1 : i
    sum = value ?? 0
  }
  flush(midi.length)

  return { hop, midi: smooth(flat, Math.round(SMOOTH_SECONDS / hop)) }
}

export const songMidiAt = (curve: PitchCurve, time: number) => {
  const index = Math.round(time / curve.hop)
  return index >= 0 && index < curve.midi.length ? curve.midi[index] : null
}

/** The song's lowest and highest sung pitch, skipping the rarest 1% at each end. Null for a silent curve. */
export const vocalRange = (curve: PitchCurve): [number, number] | null => {
  const voiced = curve.midi.filter((m): m is number => m !== null).sort((a, b) => a - b)
  if (voiced.length === 0) return null
  return [voiced[Math.floor(voiced.length * 0.01)], voiced[Math.floor(voiced.length * 0.99)]]
}

/** Fit the screen to the song's vocal range, with some room above and below. */
export const curveRange = (curve: PitchCurve, offset: number, fallback: [number, number] = [48, 72]): [number, number] => {
  const range = vocalRange(curve)
  if (!range) return fallback
  return [Math.floor(range[0] + offset) - 4, Math.ceil(range[1] + offset) + 4]
}
