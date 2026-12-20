import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { formatTime } from './formatTime'

type Props = {
  isPlaying: boolean
  currentTime: number
  duration: number
  onTogglePlay: () => void
  onSeek: (time: number) => void
  /** Start times (seconds) of pieces sung off pitch, marked red on the bar. */
  weakSpots: number[]
  spotSeconds: number
  /** Controls on the second row: track, key, microphone. */
  children: ReactNode
}

/** Arrow keys on the bar jump this many seconds. */
const KEY_STEP = 5

/** Play button, time, a seek bar with weak spots, and a row of controls. */
export const PlayerBar = ({ isPlaying, currentTime, duration, onTogglePlay, onSeek, weakSpots, spotSeconds, children }: Props) => (
  <div className="flex flex-col gap-3 rounded-xl bg-surface/70 p-3">
    <div className="flex items-center gap-3">
      <button
        type="button"
        className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-fg text-bg transition-transform hover:scale-105 active:scale-95"
        onClick={onTogglePlay}
        aria-label={isPlaying ? '暫停' : '播放'}
      >
        <Icon name={isPlaying ? 'pause' : 'play'} className="size-5" />
      </button>
      <span className="w-10 text-right text-sm text-muted tabular-nums">{formatTime(currentTime)}</span>
      <SeekBar currentTime={currentTime} duration={duration} onSeek={onSeek} weakSpots={weakSpots} spotSeconds={spotSeconds} />
      <span className="w-10 text-sm text-muted tabular-nums">{formatTime(duration)}</span>
    </div>
    <div className="flex flex-wrap items-center gap-3">{children}</div>
  </div>
)

type SeekBarProps = Pick<Props, 'currentTime' | 'duration' | 'onSeek' | 'weakSpots' | 'spotSeconds'>

const SeekBar = ({ currentTime, duration, onSeek, weakSpots, spotSeconds }: SeekBarProps) => {
  const isDraggingRef = useRef(false)
  const share = (time: number) => (duration > 0 ? Math.min(Math.max(time / duration, 0), 1) * 100 : 0)

  const seekTo = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width > 0 && duration > 0) onSeek(((event.clientX - rect.left) / rect.width) * duration)
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    isDraggingRef.current = true
    seekTo(event)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return
    if (event.buttons === 0) isDraggingRef.current = false
    else seekTo(event)
  }

  const stopDragging = () => {
    isDraggingRef.current = false
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? KEY_STEP : event.key === 'ArrowLeft' ? -KEY_STEP : 0
    if (step === 0) return
    event.preventDefault()
    onSeek(currentTime + step)
  }

  return (
    <div
      className="group relative flex h-6 min-w-0 flex-1 cursor-pointer touch-none items-center"
      role="slider"
      tabIndex={0}
      aria-label="播放進度"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(currentTime)}
      aria-valuetext={`${formatTime(currentTime)} / ${formatTime(duration)}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      onLostPointerCapture={stopDragging}
      onKeyDown={handleKeyDown}
    >
      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-line">
        <div className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${share(currentTime)}%` }} />
      </div>
      {weakSpots.map((start) => (
        <div
          key={start}
          className="pointer-events-none absolute top-1/2 h-3 -translate-y-1/2 rounded-sm bg-danger/60"
          style={{ left: `${share(start)}%`, width: `max(3px, ${share(spotSeconds)}%)` }}
          title={`${formatTime(start)} 唱得比較不準`}
        />
      ))}
      <div
        className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg opacity-0 shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        style={{ left: `${share(currentTime)}%` }}
      />
    </div>
  )
}
