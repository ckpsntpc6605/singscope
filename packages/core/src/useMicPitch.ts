import { PitchDetector } from 'pitchy'
import { useCallback, useEffect, useRef, useState } from 'react'
import { hzToMidi } from './music'

export type PitchPoint = { time: number; midi: number | null }

export type LivePitch = { hz: number; midi: number; clarity: number }

/** Below this clarity, the sound is noise or silence, not a sung note. */
const MIN_CLARITY = 0.9
const MIN_HZ = 60
const MAX_HZ = 1500
/** Keep at most this many seconds of history. */
const HISTORY_SECONDS = 60

type Options = {
  /** Clock for the history. Default: seconds since page load. Pass the song time to sync with a song. */
  getTime?: () => number
  /** Called with every new point, about 60 times a second. */
  onSample?: (point: PitchPoint) => void
}

const defaultClock = () => performance.now() / 1000

export const useMicPitch = ({ getTime = defaultClock, onSample }: Options = {}) => {
  const [isListening, setIsListening] = useState(false)
  const [current, setCurrent] = useState<LivePitch | null>(null)
  const [error, setError] = useState<string | null>(null)
  const historyRef = useRef<PitchPoint[]>([])
  const stopRef = useRef<(() => void) | null>(null)
  const getTimeRef = useRef(getTime)
  getTimeRef.current = getTime
  const onSampleRef = useRef(onSample)
  onSampleRef.current = onSample

  const stop = useCallback(() => {
    stopRef.current?.()
    stopRef.current = null
    setIsListening(false)
    setCurrent(null)
  }, [])

  const start = useCallback(async () => {
    if (stopRef.current) return
    setError(null)
    try {
      // Turn off voice processing: it distorts pitch.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
      const context = new AudioContext()
      const analyser = context.createAnalyser()
      analyser.fftSize = 2048
      context.createMediaStreamSource(stream).connect(analyser)

      const detector = PitchDetector.forFloat32Array(analyser.fftSize)
      detector.minVolumeDecibels = -45
      const buffer = new Float32Array(detector.inputLength)
      let frame = 0

      const tick = () => {
        analyser.getFloatTimeDomainData(buffer)
        const [hz, clarity] = detector.findPitch(buffer, context.sampleRate)
        const isVoiced = clarity >= MIN_CLARITY && hz >= MIN_HZ && hz <= MAX_HZ
        const midi = isVoiced ? hzToMidi(hz) : null
        const time = getTimeRef.current()

        const point = { time, midi }
        const history = historyRef.current
        history.push(point)
        onSampleRef.current?.(point)
        while (history.length > 0 && Math.abs(time - history[0].time) > HISTORY_SECONDS) history.shift()

        setCurrent(midi === null ? null : { hz, midi, clarity })
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)

      stopRef.current = () => {
        cancelAnimationFrame(frame)
        stream.getTracks().forEach((track) => track.stop())
        void context.close()
      }
      setIsListening(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const clearHistory = useCallback(() => {
    historyRef.current = []
  }, [])

  // Release the microphone when the component unmounts.
  useEffect(() => () => stopRef.current?.(), [])

  return { isListening, current, error, historyRef, start, stop, clearHistory }
}
