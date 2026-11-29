const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const BLACK_KEYS = new Set([1, 3, 6, 8, 10])

export const hzToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440)

export const midiToName = (midi: number) => {
  const rounded = Math.round(midi)
  const octave = Math.floor(rounded / 12) - 1
  return `${NOTE_NAMES[((rounded % 12) + 12) % 12]}${octave}`
}

/** Distance from the nearest note, in cents (-50 to +50). 100 cents = 1 semitone. */
export const centsOff = (midi: number) => Math.round((midi - Math.round(midi)) * 100)

export const isBlackKey = (midi: number) => BLACK_KEYS.has(((midi % 12) + 12) % 12)

export const isC = (midi: number) => ((midi % 12) + 12) % 12 === 0
