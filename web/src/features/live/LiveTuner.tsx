import { Button, centsOff, cn, midiToName, PitchCanvas, useMicPitch } from '@singscope/core'
import { Panel } from '../../components/Panel'

/** G2 to G5: covers most singing voices. */
const LIVE_RANGE: [number, number] = [43, 79]

const now = () => performance.now() / 1000

export const LiveTuner = () => {
  const mic = useMicPitch()
  const cents = mic.current ? centsOff(mic.current.midi) : 0
  const isInTune = mic.current !== null && Math.abs(cents) <= 10

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={mic.isListening ? mic.stop : mic.start}>
          {mic.isListening ? '停止' : '開啟麥克風'}
        </Button>
        {mic.error && <span className="text-sm text-danger">無法使用麥克風：{mic.error}</span>}
      </div>

      <div className="flex flex-col items-center gap-1.5 py-2">
        <div className={cn('text-6xl leading-none font-bold tabular-nums', isInTune && 'text-good')}>
          {mic.current ? midiToName(mic.current.midi) : '—'}
        </div>
        <div className="flex gap-4 text-muted tabular-nums">
          {mic.current ? (
            <>
              <span>{mic.current.hz.toFixed(1)} Hz</span>
              <span>
                {cents > 0 ? '+' : ''}
                {cents} cents
              </span>
            </>
          ) : (
            <span>{mic.isListening ? '請唱一個音…' : '按「開啟麥克風」開始'}</span>
          )}
        </div>
        <div className="relative h-2 w-full max-w-80 rounded bg-surface" aria-hidden>
          <div className="absolute -top-1 left-1/2 h-4 w-0.5 bg-good" />
          {mic.current && (
            <div
              className="absolute -top-[3px] -ml-0.5 h-3.5 w-1 rounded-sm bg-user transition-[left] duration-75 ease-linear"
              style={{ left: `${50 + cents}%` }}
            />
          )}
        </div>
      </div>

      <PitchCanvas getTime={now} range={LIVE_RANGE} userHistoryRef={mic.historyRef} playheadRatio={0.9} />
    </Panel>
  )
}
