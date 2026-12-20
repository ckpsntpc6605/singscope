import { Button, centsOff, cn, midiToName, PitchCanvas, useMicPitch } from '@singscope/core'
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { Panel } from '../../components/Panel'

/** Notes on screen at once: about as many as the song chart shows (28 to 35), so rows are as tall. */
const VISIBLE_NOTES = 29
/** Starts centered on C4: the middle of most singing voices. */
const START_RANGE: [number, number] = [46, 46 + VISIBLE_NOTES - 1]
/** The screen never scrolls past C2 to C7. */
const LOWEST = 36
const HIGHEST = 96
/** Scroll when the sung note comes this close (semitones) to the top or bottom edge. */
const EDGE = 3

/** Keep the sung note on screen: when it nears an edge, center the screen on it. */
const followRange = ([low, high]: [number, number], midi: number): [number, number] => {
  if (midi >= low + EDGE && midi <= high - EDGE) return [low, high]
  const nextLow = Math.min(Math.max(Math.round(midi) - Math.floor(VISIBLE_NOTES / 2), LOWEST), HIGHEST - VISIBLE_NOTES + 1)
  return [nextLow, nextLow + VISIBLE_NOTES - 1]
}

const now = () => performance.now() / 1000

export const LiveTuner = () => {
  const mic = useMicPitch()
  const cents = mic.current ? centsOff(mic.current.midi) : 0
  const isInTune = mic.current !== null && Math.abs(cents) <= 10
  const [range, setRange] = useState(START_RANGE)
  // Move the screen during render, not in an effect, so it never draws one frame with the note off screen.
  const nextRange = mic.current ? followRange(range, mic.current.midi) : range
  if (nextRange[0] !== range[0]) setRange(nextRange)

  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="m-0 text-xl font-semibold">即時音高</h2>
          <span className="text-sm text-muted">對著麥克風唱，看看自己唱的是什麼音、準不準。</span>
        </div>
        <Button variant="primary" className="flex items-center gap-2" onClick={mic.isListening ? mic.stop : mic.start}>
          <Icon name="mic" />
          {mic.isListening ? '停止' : '開啟麥克風'}
        </Button>
      </div>
      {mic.error && <span className="text-sm text-danger">無法使用麥克風：{mic.error}</span>}

      <div className="grid gap-2.5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex items-center gap-5 rounded-xl bg-surface/70 px-5 py-4">
          <div className={cn('w-28 text-6xl leading-none font-semibold tabular-nums', isInTune ? 'text-good' : mic.current && 'text-user')}>
            {mic.current ? midiToName(mic.current.midi) : '—'}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="text-xs text-muted">
              {mic.current ? (isInTune ? '很準！' : cents > 0 ? '有點偏高' : '有點偏低') : mic.isListening ? '請唱一個音…' : '按「開啟麥克風」開始'}
            </span>
            <div className="relative h-2 w-full rounded-full bg-line" aria-hidden>
              <div className="absolute -top-1 left-1/2 h-4 w-0.5 -translate-x-1/2 rounded bg-good" />
              {mic.current && (
                <div
                  className="absolute -top-[3px] h-3.5 w-1 -translate-x-1/2 rounded-sm bg-user transition-[left] duration-75 ease-linear"
                  style={{ left: `${50 + cents}%` }}
                />
              )}
            </div>
            <div className="flex justify-between text-[11px] text-muted">
              <span>−50</span>
              <span>0</span>
              <span>+50</span>
            </div>
          </div>
        </div>
        <Stat label="頻率" value={mic.current ? `${mic.current.hz.toFixed(1)} Hz` : '—'} />
        <Stat label="偏差" value={mic.current ? `${cents > 0 ? '+' : ''}${cents}¢` : '—'} />
      </div>

      <PitchCanvas getTime={now} range={nextRange} userHistoryRef={mic.historyRef} playheadRatio={0.9} height={420} />
    </Panel>
  )
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="flex flex-col justify-center gap-0.5 rounded-xl bg-surface/70 px-4 py-3">
    <span className="text-xs text-muted">{label}</span>
    <span className="text-2xl leading-tight font-semibold tabular-nums">{value}</span>
  </div>
)
