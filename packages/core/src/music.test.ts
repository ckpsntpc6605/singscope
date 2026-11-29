import { describe, expect, it } from 'vitest'
import { centsOff, hzToMidi, isBlackKey, midiToName } from './music'

describe('music', () => {
  it('converts A4 = 440 Hz to MIDI 69', () => {
    expect(hzToMidi(440)).toBe(69)
  })

  it('converts one octave up to +12 semitones', () => {
    expect(hzToMidi(880)).toBe(81)
  })

  it('names notes with octave numbers', () => {
    expect(midiToName(60)).toBe('C4')
    expect(midiToName(69)).toBe('A4')
    expect(midiToName(61.4)).toBe('C#4')
  })

  it('measures cents from the nearest note', () => {
    expect(centsOff(69.25)).toBe(25)
    expect(centsOff(68.8)).toBe(-20)
  })

  it('finds black keys', () => {
    expect(isBlackKey(61)).toBe(true)
    expect(isBlackKey(60)).toBe(false)
  })
})
