import { PitchCanvas } from '../../components/PitchCanvas'
import { centsOff, midiToName } from '../../lib/music'
import { useMicPitch } from './useMicPitch'

/** G2 to G5: covers most singing voices. */
const LIVE_RANGE: [number, number] = [43, 79]

const now = () => performance.now() / 1000

export const LiveTuner = () => {
  const mic = useMicPitch()
  const cents = mic.current ? centsOff(mic.current.midi) : 0
  const isInTune = mic.current !== null && Math.abs(cents) <= 10

  return (
    <section className="panel">
      <div className="toolbar">
        <button className="primary" onClick={mic.isListening ? mic.stop : mic.start}>
          {mic.isListening ? '停止' : '開啟麥克風'}
        </button>
        {mic.error && <span className="error">無法使用麥克風：{mic.error}</span>}
      </div>

      <div className="readout">
        <div className={`note ${isInTune ? 'in-tune' : ''}`}>{mic.current ? midiToName(mic.current.midi) : '—'}</div>
        <div className="detail">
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
        <div className="cents-bar" aria-hidden>
          <div className="cents-center" />
          {mic.current && <div className="cents-needle" style={{ left: `${50 + cents}%` }} />}
        </div>
      </div>

      <PitchCanvas getTime={now} range={LIVE_RANGE} userHistoryRef={mic.historyRef} playheadRatio={0.9} />
    </section>
  )
}
