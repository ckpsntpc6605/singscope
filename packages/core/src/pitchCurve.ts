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

type Segment = { start: number; end: number; mean: number }

/**
 * Split the curve into notes: runs of frames that stay within NOTE_TOLERANCE of the run's average.
 * Silence ends a run. Each segment covers frames [start, end).
 */
const findSegments = (midi: (number | null)[]): Segment[] => {
  const segments: Segment[] = []
  let start = 0
  let sum = 0
  for (let i = 0; i <= midi.length; i++) {
    const value = i < midi.length ? midi[i] : null
    const length = i - start
    if (value !== null && length > 0 && Math.abs(value - sum / length) <= NOTE_TOLERANCE) {
      sum += value
      continue
    }
    if (length > 0) segments.push({ start, end: i, mean: sum / length })
    start = value === null ? i + 1 : i
    sum = value ?? 0
  }
  return segments
}

/** True when the first and last quarter of a segment differ more than MAX_NOTE_DRIFT: a slow slide, not a held note. */
const isSlide = (midi: (number | null)[], { start, end }: Segment) => {
  const edge = Math.max(1, Math.floor((end - start) / 4))
  const head = mean(midi.slice(start, start + edge) as number[])
  const tail = mean(midi.slice(end - edge, end) as number[])
  return Math.abs(head - tail) > MAX_NOTE_DRIFT
}

/**
 * Draw each held note as a flat line at its average pitch, so vibrato and small wobbles
 * do not shake the curve. Slides between notes keep their shape. Returns a new curve.
 */
export const flattenNotes = (curve: PitchCurve): PitchCurve => {
  const { hop, midi } = curve
  const minFrames = Math.max(1, Math.round(MIN_NOTE_SECONDS / hop))
  const flat = [...midi]
  for (const segment of findSegments(midi)) {
    if (segment.end - segment.start >= minFrames && !isSlide(midi, segment)) flat.fill(segment.mean, segment.start, segment.end)
  }
  return { hop, midi: smooth(flat, Math.round(SMOOTH_SECONDS / hop)) }
}

/** Shorter notes (seconds) get no bar: they would show as dots. */
const MIN_BAR_SECONDS = 0.1
/** Two bars of the same note this close (seconds) become one bar. */
const MERGE_GAP = 0.1

/**
 * Turn the curve into note bars, like a piano roll: each note is a flat run at a whole semitone,
 * with silence (null) everywhere else. A slide becomes the notes it passes through and holds;
 * notes shorter than MIN_BAR_SECONDS are left out. Returns a new curve.
 */
export const toNoteBars = (curve: PitchCurve): PitchCurve => {
  const { hop, midi } = curve
  const minFrames = Math.max(1, Math.round(MIN_BAR_SECONDS / hop))
  const bars: Segment[] = []

  const addBar = (start: number, end: number, note: number) => {
    if (end - start < minFrames) return
    const last = bars[bars.length - 1]
    if (last && last.mean === note && start - last.end <= Math.round(MERGE_GAP / hop)) last.end = end
    else bars.push({ start, end, mean: note })
  }

  for (const segment of findSegments(midi)) {
    if (!isSlide(midi, segment)) {
      addBar(segment.start, segment.end, Math.round(segment.mean))
      continue
    }
    // A slide: keep each whole note it stays on long enough.
    let runStart = segment.start
    for (let i = segment.start + 1; i <= segment.end; i++) {
      const note = Math.round(midi[runStart] as number)
      if (i < segment.end && Math.round(midi[i] as number) === note) continue
      addBar(runStart, i, note)
      runStart = i
    }
  }

  const out: (number | null)[] = midi.map(() => null)
  for (const bar of bars) out.fill(bar.mean, bar.start, bar.end)
  return { hop, midi: out }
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
