import { useEffect, useRef, type RefObject } from 'react'
import type { PitchCurve } from '../api/songs'
import type { PitchPoint } from '../features/live/useMicPitch'
import { isBlackKey, isC, midiToName } from '../lib/music'
import { songMidiAt } from '../lib/pitchCurve'

type Props = {
  /** Clock in seconds. The playhead shows this time. */
  getTime: () => number
  /** Lowest and highest MIDI note on screen. */
  range: [number, number]
  /** The singer's own pitch, from the microphone. */
  userHistoryRef?: RefObject<PitchPoint[]>
  /** The original vocal pitch of the song. */
  songCurve?: PitchCurve
  /** Shift the song curve by this many semitones (follows the key change). */
  semitoneOffset?: number
  /** Seconds visible on screen. */
  windowSeconds?: number
  /** Playhead position from the left, 0 to 1. */
  playheadRatio?: number
  height?: number
}

const KEY_WIDTH = 44
/** Within this many semitones of the song = on pitch. 0.5 = 50 cents. */
const ON_PITCH = 0.5
/** Do not join two mic points further apart than this (seconds). */
const MAX_GAP = 0.12

const COLORS = {
  background: '#14161c',
  blackRow: '#1b1e26',
  cLine: '#2c3140',
  whiteKey: '#d9dce3',
  blackKey: '#2a2d36',
  keyLabel: '#555b6b',
  song: 'rgba(110, 168, 255, 0.85)',
  user: '#ff9f43',
  userOnPitch: '#3ddc84',
  playhead: 'rgba(255, 255, 255, 0.5)',
}

export const PitchCanvas = ({
  getTime,
  range,
  userHistoryRef,
  songCurve,
  semitoneOffset = 0,
  windowSeconds = 8,
  playheadRatio = 0.3,
  height = 360,
}: Props) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // The draw loop reads the newest props from here, so it never restarts.
  const propsRef = useRef({ getTime, range, userHistoryRef, songCurve, semitoneOffset, windowSeconds, playheadRatio })
  propsRef.current = { getTime, range, userHistoryRef, songCurve, semitoneOffset, windowSeconds, playheadRatio }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let frame = 0

    const draw = () => {
      const p = propsRef.current
      const dpr = window.devicePixelRatio || 1
      const width = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(width * dpr)
        canvas.height = Math.round(h * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const [low, high] = p.range
      const rowHeight = h / (high - low + 1)
      const yOf = (midi: number) => h - (midi - low + 0.5) * rowHeight
      const gridWidth = width - KEY_WIDTH
      const now = p.getTime()
      const t0 = now - p.windowSeconds * p.playheadRatio
      const xOf = (time: number) => KEY_WIDTH + ((time - t0) / p.windowSeconds) * gridWidth

      // Grid rows: darker rows for black keys, a line under each C.
      ctx.fillStyle = COLORS.background
      ctx.fillRect(0, 0, width, h)
      for (let m = low; m <= high; m++) {
        const top = yOf(m) - rowHeight / 2
        if (isBlackKey(m)) {
          ctx.fillStyle = COLORS.blackRow
          ctx.fillRect(KEY_WIDTH, top, gridWidth, rowHeight)
        }
        if (isC(m)) {
          ctx.fillStyle = COLORS.cLine
          ctx.fillRect(KEY_WIDTH, top + rowHeight - 1, gridWidth, 1)
        }
      }

      // Song curve.
      const curve = p.songCurve
      if (curve) {
        ctx.strokeStyle = COLORS.song
        ctx.lineWidth = Math.max(3, rowHeight * 0.6)
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.beginPath()
        const first = Math.max(0, Math.floor(t0 / curve.hop))
        const last = Math.min(curve.midi.length - 1, Math.ceil((t0 + p.windowSeconds) / curve.hop))
        let isDrawing = false
        for (let i = first; i <= last; i++) {
          const midi = curve.midi[i]
          if (midi === null) {
            isDrawing = false
            continue
          }
          const x = xOf(i * curve.hop)
          const y = yOf(midi + p.semitoneOffset)
          if (isDrawing) ctx.lineTo(x, y)
          else ctx.moveTo(x, y)
          isDrawing = true
        }
        ctx.stroke()
      }

      // Singer's pitch. Green when within 50 cents of the song.
      const history = p.userHistoryRef?.current ?? []
      ctx.lineWidth = 3
      ctx.lineCap = 'round'
      for (let i = 1; i < history.length; i++) {
        const a = history[i - 1]
        const b = history[i]
        if (a.midi === null || b.midi === null) continue
        if (b.time - a.time > MAX_GAP || b.time < a.time) continue
        if (b.time < t0 || a.time > t0 + p.windowSeconds) continue
        const target = curve ? songMidiAt(curve, b.time) : null
        const isOnPitch = target !== null && Math.abs(target + p.semitoneOffset - b.midi) <= ON_PITCH
        ctx.strokeStyle = isOnPitch ? COLORS.userOnPitch : COLORS.user
        ctx.beginPath()
        ctx.moveTo(xOf(a.time), yOf(a.midi))
        ctx.lineTo(xOf(b.time), yOf(b.midi))
        ctx.stroke()
      }

      // Playhead.
      ctx.fillStyle = COLORS.playhead
      ctx.fillRect(xOf(now), 0, 1.5, h)

      // Piano keys on the left.
      for (let m = low; m <= high; m++) {
        const top = yOf(m) - rowHeight / 2
        ctx.fillStyle = isBlackKey(m) ? COLORS.blackKey : COLORS.whiteKey
        ctx.fillRect(0, top + 0.5, KEY_WIDTH - 2, rowHeight - 1)
        if (isC(m) && rowHeight >= 7) {
          ctx.fillStyle = COLORS.keyLabel
          ctx.font = `${Math.min(11, rowHeight)}px system-ui, sans-serif`
          ctx.textBaseline = 'middle'
          ctx.fillText(midiToName(m), 4, yOf(m))
        }
      }

      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])

  return <canvas ref={canvasRef} className="pitch-canvas" style={{ height }} />
}
