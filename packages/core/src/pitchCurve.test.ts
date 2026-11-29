import { describe, expect, it } from 'vitest'
import { curveRange, songMidiAt, type PitchCurve } from './pitchCurve'

const curve: PitchCurve = { hop: 0.01, midi: [null, 60, 62, 64, null] }

describe('songMidiAt', () => {
  it('returns the value at the nearest frame', () => {
    expect(songMidiAt(curve, 0.02)).toBe(62)
    expect(songMidiAt(curve, 0.014)).toBe(60)
  })

  it('returns null outside the curve or in silence', () => {
    expect(songMidiAt(curve, -1)).toBeNull()
    expect(songMidiAt(curve, 5)).toBeNull()
    expect(songMidiAt(curve, 0)).toBeNull()
  })
})

describe('curveRange', () => {
  it('adds 4 semitones of room and follows the key offset', () => {
    expect(curveRange(curve, 0)).toEqual([56, 68])
    expect(curveRange(curve, 3)).toEqual([59, 71])
  })

  it('uses the fallback for a silent curve', () => {
    expect(curveRange({ hop: 0.01, midi: [null] }, 0, [40, 50])).toEqual([40, 50])
  })
})
