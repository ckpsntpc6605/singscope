/** Pitch curve: one value every `hop` seconds. `null` means no singing. */
export type PitchCurve = {
  hop: number
  midi: (number | null)[]
}

export const songMidiAt = (curve: PitchCurve, time: number) => {
  const index = Math.round(time / curve.hop)
  return index >= 0 && index < curve.midi.length ? curve.midi[index] : null
}

/** Fit the screen to the song's vocal range, with some room above and below. */
export const curveRange = (curve: PitchCurve, offset: number, fallback: [number, number] = [48, 72]): [number, number] => {
  const voiced = curve.midi.filter((m): m is number => m !== null).sort((a, b) => a - b)
  if (voiced.length === 0) return fallback
  const low = voiced[Math.floor(voiced.length * 0.01)]
  const high = voiced[Math.floor(voiced.length * 0.99)]
  return [Math.floor(low + offset) - 4, Math.ceil(high + offset) + 4]
}
