import type { PitchCurve } from '@singscope/core'
import { hzToMidi } from '@singscope/core'
import { BINS, CREPE_RATE, decodeFrame, frameDb, normalizeFrame, WINDOW, type InferFn } from './crepe'

export const HOP_SECONDS = 0.01
/** Mixed music is less periodic than a clean vocal, so this is a bit lower than the server's 0.5. */
const MIN_PERIODICITY = 0.45
const MIN_DB = -45
/** A jump larger than this between chunks = the user seeked. */
const MAX_TIME_JUMP = 0.25
/** Keep this much audio history (seconds of audio). */
const BUFFER_SECONDS = 1
/** If analysis falls this far behind, skip ahead instead of catching up. */
const MAX_BACKLOG = 0.5
const MEDIAN = 5

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

/**
 * Turns a live 16 kHz audio stream into a pitch curve, frame by frame.
 * Writes only into empty slots, so cached values from an earlier play are kept.
 */
export class StreamingPitchAnalyzer {
  private buffer = new Float32Array(0)
  /** Video time of the last sample in the buffer. */
  private bufferEnd = 0
  /** Video seconds per audio sample (changes with the playback speed). */
  private secondsPerSample = 1 / CREPE_RATE
  private nextFrameTime: number | null = null
  private raw = new Map<number, number | null>()
  private queue: Promise<void> = Promise.resolve()
  private frames = new Float32Array(WINDOW * 64)

  constructor(
    private readonly curve: PitchCurve,
    private readonly infer: InferFn,
    private readonly onWrite: () => void,
  ) {}

  push(samples: Float32Array, endTime: number, rate: number) {
    this.queue = this.queue.then(() => this.process(samples, endTime, rate)).catch((err) => console.error(err))
  }

  private reset() {
    this.buffer = new Float32Array(0)
    this.nextFrameTime = null
    this.raw.clear()
  }

  private async process(samples: Float32Array, endTime: number, rate: number) {
    const secondsPerSample = rate / CREPE_RATE
    const expectedEnd = this.bufferEnd + samples.length * secondsPerSample
    const rateChanged = Math.abs(secondsPerSample - this.secondsPerSample) > 1e-9
    if (rateChanged || Math.abs(endTime - expectedEnd) > MAX_TIME_JUMP) this.reset()
    this.secondsPerSample = secondsPerSample

    const keep = Math.min(this.buffer.length, CREPE_RATE * BUFFER_SECONDS)
    const next = new Float32Array(keep + samples.length)
    next.set(this.buffer.subarray(this.buffer.length - keep))
    next.set(samples, keep)
    this.buffer = next
    this.bufferEnd = endTime

    const bufferStart = endTime - (this.buffer.length - 1) * secondsPerSample
    const halfWindow = (WINDOW / 2) * secondsPerSample
    const lastFrameTime = endTime - halfWindow
    if (this.nextFrameTime === null || this.nextFrameTime < bufferStart + halfWindow) {
      this.nextFrameTime = Math.ceil((bufferStart + halfWindow) / HOP_SECONDS) * HOP_SECONDS
    }
    if (lastFrameTime - this.nextFrameTime > MAX_BACKLOG) {
      this.nextFrameTime = Math.ceil((lastFrameTime - MAX_BACKLOG) / HOP_SECONDS) * HOP_SECONDS
    }

    const times: number[] = []
    const loudness: number[] = []
    for (let time = this.nextFrameTime; time <= lastFrameTime && times.length < 64; time += HOP_SECONDS) {
      const center = Math.round((time - bufferStart) / secondsPerSample)
      if (center - WINDOW / 2 < 0 || center + WINDOW / 2 > this.buffer.length) continue
      const frame = this.frames.subarray(times.length * WINDOW, (times.length + 1) * WINDOW)
      frame.set(this.buffer.subarray(center - WINDOW / 2, center + WINDOW / 2))
      loudness.push(frameDb(frame))
      normalizeFrame(frame)
      times.push(time)
    }
    if (times.length === 0) return
    this.nextFrameTime = times[times.length - 1] + HOP_SECONDS

    const probs = await this.infer(this.frames, times.length)
    times.forEach((time, i) => {
      const { hz, periodicity } = decodeFrame(probs, i * BINS)
      const isVoiced = periodicity >= MIN_PERIODICITY && loudness[i] >= MIN_DB
      this.writeFrame(Math.round(time / HOP_SECONDS), isVoiced ? hzToMidi(hz) : null)
    })
    this.onWrite()
  }

  /** Store the raw value, then write a median-smoothed value 2 frames back. */
  private writeFrame(index: number, midi: number | null) {
    this.raw.set(index, midi)
    this.raw.delete(index - 20)
    const center = index - Math.floor(MEDIAN / 2)
    if (center < 0 || center >= this.curve.midi.length || this.curve.midi[center] !== null) return
    const window: number[] = []
    for (let i = center - 2; i <= center + 2; i++) {
      const value = this.raw.get(i)
      if (value === undefined) return
      if (value !== null) window.push(value)
    }
    const centerValue = this.raw.get(center)
    if (centerValue === null || centerValue === undefined || window.length < 3) return
    this.curve.midi[center] = Math.round(median(window) * 100) / 100
  }
}
