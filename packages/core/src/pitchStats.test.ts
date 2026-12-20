import { describe, expect, it } from 'vitest'
import { addSample, createStats, summarize } from './pitchStats'

/** Feed `count` samples, 1/60 s apart, starting at `start` seconds. */
const sing = (stats: ReturnType<typeof createStats>, start: number, count: number, midi: number | null, target: number | null) => {
  for (let i = 0; i < count; i++) addSample(stats, start + i / 60, midi, target)
}

describe('pitch stats', () => {
  it('is empty before you sing', () => {
    expect(summarize(createStats())).toEqual({ accuracy: null, averageOffset: null, highest: null, weakSpots: [] })
  })

  it('counts on-pitch samples and the average offset', () => {
    const stats = createStats()
    sing(stats, 0, 30, 60.2, 60)
    sing(stats, 0.5, 30, 60.8, 60)
    const summary = summarize(stats)
    expect(summary.accuracy).toBeCloseTo(0.5)
    expect(summary.averageOffset).toBe(50)
  })

  it('leaves a wrong note out of the average offset', () => {
    const stats = createStats()
    sing(stats, 0, 30, 59.9, 60)
    sing(stats, 0.5, 30, 67, 60)
    expect(summarize(stats).averageOffset).toBe(-10)
  })

  it('takes the highest note only when it is held', () => {
    const stats = createStats()
    sing(stats, 0, 30, 64, null)
    sing(stats, 0.5, 3, 72, null)
    expect(summarize(stats).highest).toBe(64)
  })

  it('marks the pieces sung off pitch', () => {
    const stats = createStats()
    sing(stats, 0, 60, 60, 60)
    sing(stats, 2, 60, 62, 60)
    sing(stats, 4, 5, 62, 60)
    expect(summarize(stats).weakSpots).toEqual([2])
  })
})
