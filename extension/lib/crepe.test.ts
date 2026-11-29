import { describe, expect, it } from 'vitest'
import { BINS, decodeFrame, frameDb, normalizeFrame } from './crepe'
import { decodeSamples, encodeSamples } from './protocol'
import { decodeCurve, encodeCurve } from './curveCache'

const CENTS_OFFSET = 1997.3794084376191
const binOfHz = (hz: number) => (1200 * Math.log2(hz / 10) - CENTS_OFFSET) / 20

describe('decodeFrame', () => {
  it('finds the frequency of a single peak', () => {
    const probs = new Float32Array(BINS)
    const bin = Math.round(binOfHz(440))
    probs[bin] = 0.9
    const { hz, periodicity } = decodeFrame(probs)
    expect(Math.abs(1200 * Math.log2(hz / 440))).toBeLessThan(10)
    expect(periodicity).toBeCloseTo(0.9)
  })

  it('interpolates between two equal neighbor bins', () => {
    const probs = new Float32Array(BINS)
    const bin = Math.floor(binOfHz(300))
    probs[bin] = 0.8
    probs[bin + 1] = 0.8
    const expectedCents = 20 * bin + 10 + CENTS_OFFSET
    expect(decodeFrame(probs).hz).toBeCloseTo(10 * 2 ** (expectedCents / 1200), 3)
  })

  it('ignores peaks outside 60–1100 Hz', () => {
    const probs = new Float32Array(BINS)
    probs[0] = 1 // ~32 Hz
    probs[Math.round(binOfHz(200))] = 0.6
    expect(Math.abs(1200 * Math.log2(decodeFrame(probs).hz / 200))).toBeLessThan(20)
  })
})

describe('frames', () => {
  it('normalizes to zero mean and unit std', () => {
    const frame = Float32Array.from({ length: 1024 }, (_, i) => 3 + Math.sin(i))
    normalizeFrame(frame)
    const mean = frame.reduce((a, b) => a + b, 0) / frame.length
    const std = Math.sqrt(frame.reduce((a, b) => a + (b - mean) ** 2, 0) / frame.length)
    expect(mean).toBeCloseTo(0, 5)
    expect(std).toBeCloseTo(1, 5)
  })

  it('measures loudness in dB', () => {
    expect(frameDb(new Float32Array(1024).fill(1))).toBeCloseTo(0, 3)
    expect(frameDb(new Float32Array(1024))).toBeLessThan(-100)
  })
})

describe('encoding', () => {
  it('round-trips audio samples within Int16 precision', () => {
    const samples = Float32Array.from([0, 0.5, -0.5, 1, -1])
    decodeSamples(encodeSamples(samples)).forEach((v, i) => expect(v).toBeCloseTo(samples[i], 4))
  })

  it('round-trips a pitch curve with nulls', () => {
    const curve = { hop: 0.01, midi: [null, 60.25, 71.5, null] }
    expect(decodeCurve(encodeCurve(curve), 0.01)).toEqual(curve)
  })
})
