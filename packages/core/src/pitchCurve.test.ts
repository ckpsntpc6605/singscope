import { describe, expect, it } from 'vitest'
import { curveRange, flattenNotes, songMidiAt, toNoteBars, vocalRange, type PitchCurve } from './pitchCurve'

const curve: PitchCurve = { hop: 0.01, midi: [null, 60, 62, 64, null] }

const repeat = <T,>(value: T, count: number): T[] => Array.from({ length: count }, () => value)

describe('flattenNotes', () => {
  it('draws a wobbly held note as a flat line at its average', () => {
    const wobble = Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 60.3 : 59.7))
    const { midi } = flattenNotes({ hop: 0.01, midi: wobble })
    midi.forEach((value) => expect(value).toBeCloseTo(60))
  })

  it('keeps the step between two notes', () => {
    const { midi } = flattenNotes({ hop: 0.01, midi: [...repeat(60, 20), ...repeat(62, 20)] })
    expect(midi[0]).toBeCloseTo(60)
    expect(midi[39]).toBeCloseTo(62)
  })

  it('keeps the shape of a slow slide', () => {
    const slide = Array.from({ length: 30 }, (_, i) => 60 + i * 0.1)
    const { midi } = flattenNotes({ hop: 0.01, midi: slide })
    expect(midi[0]).toBeLessThan(60.5)
    expect(midi[29]).toBeGreaterThan(62.5)
  })

  it('keeps silence and does not change the input', () => {
    const input: PitchCurve = { hop: 0.01, midi: [null, ...repeat(60.2, 10), null, null] }
    const { midi } = flattenNotes(input)
    expect(midi[0]).toBeNull()
    expect(midi.slice(-2)).toEqual([null, null])
    expect(input.midi[1]).toBe(60.2)
  })
})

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

describe('vocalRange', () => {
  it('returns the lowest and highest sung pitch', () => {
    expect(vocalRange(curve)).toEqual([60, 64])
  })

  it('returns null for a silent curve', () => {
    expect(vocalRange({ hop: 0.01, midi: [null, null] })).toBeNull()
  })
})

describe('toNoteBars', () => {
  it('draws a wobbly held note as one bar on the nearest semitone', () => {
    const wobble = Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 60.5 : 60.0))
    const { midi } = toNoteBars({ hop: 0.01, midi: wobble })
    expect(midi).toEqual(repeat(60, 30))
  })

  it('keeps two notes as two bars', () => {
    const { midi } = toNoteBars({ hop: 0.01, midi: [...repeat(60.1, 20), ...repeat(61.9, 20)] })
    expect(midi).toEqual([...repeat(60, 20), ...repeat(62, 20)])
  })

  it('leaves out notes shorter than 0.1 s', () => {
    const { midi } = toNoteBars({ hop: 0.01, midi: [...repeat(60, 20), ...repeat(65, 8), null] })
    expect(midi).toEqual([...repeat(60, 20), ...repeat(null, 9)])
  })

  it('turns a slow slide into the notes it holds', () => {
    const slide = [...repeat(60, 15), ...Array.from({ length: 10 }, (_, i) => 60 + i * 0.2), ...repeat(62, 15)]
    const { midi } = toNoteBars({ hop: 0.01, midi: slide })
    expect(midi[0]).toBe(60)
    expect(midi[midi.length - 1]).toBe(62)
    midi.forEach((value) => expect(value === null || Number.isInteger(value)).toBe(true))
  })

  it('joins a short gap inside one note', () => {
    const { midi } = toNoteBars({ hop: 0.01, midi: [...repeat(60, 20), null, null, ...repeat(60, 20)] })
    expect(midi).toEqual(repeat(60, 42))
  })
})
