/** Within this many semitones of the song = on pitch. 0.5 = 50 cents. */
export const ON_PITCH = 0.5
/** Only samples this close to the song (semitones) count toward the average offset, so a wrong note does not swamp it. */
const MAX_OFFSET = 1
/** A note must be held this long (seconds) to count as the highest note. A short crack does not count. */
const MIN_HOLD = 0.15
/** The song is cut into pieces this long (seconds) to find where you sing off pitch. */
export const SPOT_SECONDS = 2
/** A piece needs this many compared samples (about a third of a second) before it can be marked. */
const MIN_SPOT_SAMPLES = 20
/** A piece where less than this share of samples is on pitch is a weak spot. */
const WEAK_SHARE = 0.5

type Spot = { compared: number; onPitch: number }

/**
 * Running totals for one practice run. Mutable on purpose: it takes about 60 samples a second.
 * Read it with `summarize`.
 */
export type PitchStats = {
  /** Samples where you sang and the song has a note. */
  compared: number
  onPitch: number
  /** Sum of (your pitch − song pitch) in cents, over samples within MAX_OFFSET. */
  offsetSum: number
  offsetCount: number
  /** Highest note held at least MIN_HOLD seconds. */
  highest: number | null
  /** The note being held now and when it started. */
  run: { note: number; since: number } | null
  spots: Map<number, Spot>
}

export const createStats = (): PitchStats => ({
  compared: 0,
  onPitch: 0,
  offsetSum: 0,
  offsetCount: 0,
  highest: null,
  run: null,
  spots: new Map(),
})

/**
 * Add one microphone sample. `target` is the song's note at that time with the key change applied,
 * or null when the song is silent there.
 */
export const addSample = (stats: PitchStats, time: number, midi: number | null, target: number | null) => {
  if (midi === null) {
    stats.run = null
    return
  }

  const note = Math.round(midi)
  if (stats.run?.note !== note) stats.run = { note, since: time }
  else if (time - stats.run.since >= MIN_HOLD && (stats.highest === null || note > stats.highest)) stats.highest = note

  if (target === null) return
  const diff = midi - target
  const isOnPitch = Math.abs(diff) <= ON_PITCH
  stats.compared++
  if (isOnPitch) stats.onPitch++
  if (Math.abs(diff) <= MAX_OFFSET) {
    stats.offsetSum += diff * 100
    stats.offsetCount++
  }

  const key = Math.floor(time / SPOT_SECONDS)
  const spot = stats.spots.get(key) ?? { compared: 0, onPitch: 0 }
  spot.compared++
  if (isOnPitch) spot.onPitch++
  stats.spots.set(key, spot)
}

export type StatsSummary = {
  /** Share of compared samples on pitch, 0 to 1. Null before you sing along. */
  accuracy: number | null
  /** Average cents above (+) or below (−) the song. */
  averageOffset: number | null
  highest: number | null
  /** Start times (seconds) of the pieces you sang off pitch, in order. */
  weakSpots: number[]
}

export const summarize = (stats: PitchStats): StatsSummary => ({
  accuracy: stats.compared === 0 ? null : stats.onPitch / stats.compared,
  averageOffset: stats.offsetCount === 0 ? null : Math.round(stats.offsetSum / stats.offsetCount),
  highest: stats.highest,
  weakSpots: [...stats.spots]
    .filter(([, spot]) => spot.compared >= MIN_SPOT_SAMPLES && spot.onPitch / spot.compared < WEAK_SHARE)
    .map(([key]) => key * SPOT_SECONDS)
    .sort((a, b) => a - b),
})
