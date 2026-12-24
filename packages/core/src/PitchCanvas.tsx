import { useEffect, useRef, type PointerEvent, type RefObject } from 'react'
import { isBlackKey, isC, midiToName } from './music'
import { songMidiAt, type PitchCurve } from './pitchCurve'
import { ON_PITCH } from './pitchStats'
import { cn } from './ui/cn'
import type { PitchPoint } from './useMicPitch'

type Props = {
  /** Clock in seconds. The playhead shows this time. */
  getTime: () => number
  /** Lowest and highest MIDI note on screen. */
  range: [number, number]
  /** The singer's own pitch, from the microphone. */
  userHistoryRef?: RefObject<PitchPoint[]>
  /** The original vocal pitch of the song. */
  songCurve?: PitchCurve
  /** 'notes': the song curve is note bars (see toNoteBars), drawn as separate bars. Default 'curve': one line. */
  songStyle?: 'curve' | 'notes'
  /** Shift the song curve by this many semitones (follows the key change). */
  semitoneOffset?: number
  /** Seconds visible on screen. */
  windowSeconds?: number
  /** Playhead position from the left, 0 to 1. */
  playheadRatio?: number
  height?: number
  /** Called with a new time while the user drags the chart sideways. Without it, the chart cannot be dragged. */
  onSeek?: (time: number) => void
}

const KEY_WIDTH = 60
const LINE_WIDTH = 2
/** Note bars: thickness as a share of a row, at most NOTE_MAX_WIDTH px, with this much space (px) between bars. */
const NOTE_WIDTH_SHARE = 0.5
const NOTE_MAX_WIDTH = 8
const NOTE_GAP = 2
/** Label every white key when a row is at least this tall (px). Otherwise only C. */
const MIN_ROW_FOR_ALL_LABELS = 11
/** A mic point older than this (seconds) no longer marks a key. */
const MAX_USER_AGE = 0.2
/** Do not join two points further apart than this (semitones): a jump, not a slide. */
const MAX_JUMP = 2.5
/** Do not join two mic points further apart than this (seconds). */
const MAX_GAP = 0.12

const COLORS = {
  background: '#14161c',
  blackRow: '#1b1e26',
  cLine: '#2c3140',
  whiteKey: '#d9dce3',
  blackKey: '#2a2d36',
  keyLabel: '#6b7180',
  keyLabelC: '#2c303a',
  keySong: '#6ea8ff',
  keyUser: '#ff9f43',
  keyLabelOnColor: '#0b1020',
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
  songStyle = 'curve',
  semitoneOffset = 0,
  windowSeconds = 8,
  playheadRatio = 0.3,
  height = 360,
  onSeek,
}: Props) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // Pointer x at the last drag step, or null when not dragging.
  const dragXRef = useRef<number | null>(null)
  // Drag distance (seconds) not yet sent to onSeek. Seeks go out at most once per frame.
  const pendingSeekRef = useRef(0)
  const seekFrameRef = useRef(0)
  // The draw loop reads the newest props from here, so it never restarts.
  const propsRef = useRef({ getTime, range, userHistoryRef, songCurve, songStyle, semitoneOffset, windowSeconds, playheadRatio })
  propsRef.current = { getTime, range, userHistoryRef, songCurve, songStyle, semitoneOffset, windowSeconds, playheadRatio }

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

      // Song: note bars, or one curve.
      const curve = p.songCurve
      if (curve && p.songStyle === 'notes') {
        ctx.strokeStyle = COLORS.song
        ctx.lineWidth = Math.max(LINE_WIDTH, Math.min(NOTE_MAX_WIDTH, rowHeight * NOTE_WIDTH_SHARE))
        ctx.lineCap = 'round'
        ctx.beginPath()
        // Bars that start before the screen still need their start frame, so look back from the left edge.
        let i = Math.max(0, Math.floor(t0 / curve.hop))
        while (i > 0 && curve.midi[i - 1] !== null && curve.midi[i - 1] === curve.midi[i]) i--
        const last = Math.min(curve.midi.length, Math.ceil((t0 + p.windowSeconds) / curve.hop) + 1)
        while (i < last) {
          const note = curve.midi[i]
          let end = i + 1
          while (end < curve.midi.length && curve.midi[end] === note) end++
          if (note !== null) {
            const y = yOf(note + p.semitoneOffset)
            const inset = ctx.lineWidth / 2 + NOTE_GAP / 2
            const x1 = xOf(i * curve.hop) + inset
            const x2 = Math.max(x1, xOf(end * curve.hop) - inset)
            ctx.moveTo(x1, y)
            ctx.lineTo(x2, y)
          }
          i = end
        }
        ctx.stroke()
      } else if (curve) {
        ctx.strokeStyle = COLORS.song
        ctx.lineWidth = LINE_WIDTH
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.beginPath()
        const first = Math.max(0, Math.floor(t0 / curve.hop))
        const last = Math.min(curve.midi.length - 1, Math.ceil((t0 + p.windowSeconds) / curve.hop))
        let previous: number | null = null
        for (let i = first; i <= last; i++) {
          const midi = curve.midi[i]
          if (midi === null) {
            previous = null
            continue
          }
          const x = xOf(i * curve.hop)
          const y = yOf(midi + p.semitoneOffset)
          if (previous !== null && Math.abs(midi - previous) <= MAX_JUMP) ctx.lineTo(x, y)
          else ctx.moveTo(x, y)
          previous = midi
        }
        ctx.stroke()
      }

      // Singer's pitch. Green when within 50 cents of the song.
      const history = p.userHistoryRef?.current ?? []
      ctx.lineWidth = LINE_WIDTH
      ctx.lineCap = 'round'
      for (let i = 1; i < history.length; i++) {
        const a = history[i - 1]
        const b = history[i]
        if (a.midi === null || b.midi === null) continue
        if (b.time - a.time > MAX_GAP || b.time < a.time || Math.abs(b.midi - a.midi) > MAX_JUMP) continue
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

      // Piano keys on the left. Blue = the song's note at the playhead. Orange = the note you sing now.
      const songAtPlayhead = curve ? songMidiAt(curve, now) : null
      const songKey = songAtPlayhead === null ? null : Math.round(songAtPlayhead + p.semitoneOffset)
      const lastPoint = history[history.length - 1]
      const userKey =
        lastPoint && lastPoint.midi !== null && Math.abs(now - lastPoint.time) <= MAX_USER_AGE ? Math.round(lastPoint.midi) : null
      const showAllLabels = rowHeight >= MIN_ROW_FOR_ALL_LABELS
      ctx.textBaseline = 'middle'
      for (let m = low; m <= high; m++) {
        const top = yOf(m) - rowHeight / 2
        const highlight = m === userKey ? COLORS.keyUser : m === songKey ? COLORS.keySong : null
        ctx.fillStyle = highlight ?? (isBlackKey(m) ? COLORS.blackKey : COLORS.whiteKey)
        ctx.fillRect(0, top + 0.5, KEY_WIDTH - 2, rowHeight - 1)

        const shouldLabel = isC(m) || (showAllLabels && (!isBlackKey(m) || highlight !== null))
        if (!shouldLabel || rowHeight < 7) continue
        const size = isC(m) ? Math.min(12, rowHeight) : Math.min(10, rowHeight - 1)
        ctx.font = `${isC(m) ? 700 : 500} ${size}px system-ui, sans-serif`
        ctx.fillStyle = highlight ? COLORS.keyLabelOnColor : isC(m) ? COLORS.keyLabelC : COLORS.keyLabel
        ctx.fillText(midiToName(m), 6, yOf(m))
      }

      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => () => cancelAnimationFrame(seekFrameRef.current), [])

  const handlePointerUp = () => {
    dragXRef.current = null
  }

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!onSeek || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragXRef.current = event.clientX
  }

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const lastX = dragXRef.current
    if (!onSeek || lastX === null) return
    // The button was released where we could not see it (e.g. in another window): the drag is over.
    if (event.buttons === 0) return handlePointerUp()
    const gridWidth = event.currentTarget.clientWidth - KEY_WIDTH
    const dx = event.clientX - lastX
    if (dx === 0 || gridWidth <= 0) return
    dragXRef.current = event.clientX
    // The chart follows the pointer: dragging left moves forward in time.
    pendingSeekRef.current -= (dx / gridWidth) * windowSeconds
    if (seekFrameRef.current) return
    seekFrameRef.current = requestAnimationFrame(() => {
      // Step from the current time, so playback keeps running while the pointer holds still.
      onSeek(getTime() + pendingSeekRef.current)
      pendingSeekRef.current = 0
      seekFrameRef.current = 0
    })
  }

  return (
    <canvas
      ref={canvasRef}
      className={cn('block w-full rounded-lg border border-line', onSeek && 'cursor-grab touch-pan-y active:cursor-grabbing')}
      style={{ height }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
    />
  )
}
