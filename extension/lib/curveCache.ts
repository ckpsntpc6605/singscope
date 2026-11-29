import type { PitchCurve } from '@singscope/core'
import { HOP_SECONDS } from './analyzer'

/**
 * Pitch curves per YouTube video, in chrome.storage.local.
 * Only pitch numbers are stored, never audio.
 * Format: MIDI × 100 as Int16 (0 = no singing), base64. About 50 KB for a 4-minute song.
 */
type Stored = { hop: number; data: string; savedAt: number }

const keyOf = (videoId: string) => `curve:${videoId}`

export const emptyCurve = (duration: number): PitchCurve => ({
  hop: HOP_SECONDS,
  midi: new Array(Math.ceil(duration / HOP_SECONDS) + 1).fill(null),
})

export const encodeCurve = (curve: PitchCurve) => {
  const ints = Int16Array.from(curve.midi, (m) => (m === null ? 0 : Math.round(m * 100)))
  const bytes = new Uint8Array(ints.buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}

export const decodeCurve = (data: string, hop: number): PitchCurve => {
  const binary = atob(data)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return { hop, midi: Array.from(new Int16Array(bytes.buffer), (v) => (v === 0 ? null : v / 100)) }
}

/** Load the cached curve, sized to the video duration. */
export const loadCurve = async (videoId: string, duration: number): Promise<PitchCurve> => {
  const curve = emptyCurve(duration)
  const stored = (await chrome.storage.local.get(keyOf(videoId)))[keyOf(videoId)] as Stored | undefined
  if (stored && stored.hop === HOP_SECONDS) {
    decodeCurve(stored.data, stored.hop).midi.forEach((m, i) => {
      if (i < curve.midi.length) curve.midi[i] = m
    })
  }
  return curve
}

export const saveCurve = (videoId: string, curve: PitchCurve) =>
  chrome.storage.local.set({ [keyOf(videoId)]: { hop: curve.hop, data: encodeCurve(curve), savedAt: Date.now() } satisfies Stored })

export const clearCurve = (videoId: string) => chrome.storage.local.remove(keyOf(videoId))

export const coverage = (curve: PitchCurve) => {
  const voiced = curve.midi.reduce<number>((count, m) => count + (m === null ? 0 : 1), 0)
  return curve.midi.length === 0 ? 0 : voiced / curve.midi.length
}
