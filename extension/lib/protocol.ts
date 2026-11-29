/** Messages between the YouTube content script and the side panel (over a chrome.runtime port). */

export const PORT_NAME = 'singscope'

export type AudioStatus = 'idle' | 'needs-click' | 'running' | 'error'

export type PageState = {
  videoId: string | null
  title: string
  duration: number
  isAd: boolean
  status: AudioStatus
  error: string | null
  semitones: number
}

export type Clock = {
  time: number
  paused: boolean
  rate: number
  /** Date.now() when `time` was read. Both sides share the same wall clock. */
  sentAt: number
}

export type ContentMessage =
  | { type: 'state'; state: PageState }
  | { type: 'clock'; clock: Clock }
  /** 16 kHz mono audio, Int16 in base64. `endTime` = video time of the last sample. */
  | { type: 'audio'; videoId: string; samples: string; endTime: number; rate: number }

export type PanelMessage = { type: 'enable' } | { type: 'setKey'; semitones: number }

export const clockTime = (clock: Clock, now = Date.now()) =>
  clock.paused ? clock.time : clock.time + ((now - clock.sentAt) / 1000) * clock.rate

/** Float32 → Int16 → base64. Ports send JSON, and a raw Float32Array does not survive JSON. */
export const encodeSamples = (samples: Float32Array) => {
  const ints = new Int16Array(samples.length)
  for (let i = 0; i < samples.length; i++) ints[i] = Math.max(-1, Math.min(1, samples[i])) * 32767
  const bytes = new Uint8Array(ints.buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}

export const decodeSamples = (encoded: string) => {
  const binary = atob(encoded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  const ints = new Int16Array(bytes.buffer)
  const samples = new Float32Array(ints.length)
  for (let i = 0; i < ints.length; i++) samples[i] = ints[i] / 32767
  return samples
}
