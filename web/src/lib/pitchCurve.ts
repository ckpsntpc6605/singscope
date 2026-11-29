import type { PitchCurve } from '../api/songs'

export const songMidiAt = (curve: PitchCurve, time: number) => {
  const index = Math.round(time / curve.hop)
  return index >= 0 && index < curve.midi.length ? curve.midi[index] : null
}
