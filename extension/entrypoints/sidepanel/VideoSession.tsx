import { curveRange, PitchCanvas, useMicPitch, type PitchCurve } from '@singscope/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { StreamingPitchAnalyzer } from '../../lib/analyzer'
import type { InferFn } from '../../lib/crepe'
import { clearCurve, coverage, loadCurve, saveCurve } from '../../lib/curveCache'
import { clockTime, decodeSamples, type PageState } from '../../lib/protocol'
import type { useYoutubeTab } from './useYoutubeTab'

const MAX_SEMITONES = 12
const QUALITY_LIMIT = 4
const SAVE_INTERVAL_MS = 5000
const RANGE_INTERVAL_MS = 2000
/** G2 to E5, before the song has enough data. */
const DEFAULT_RANGE: [number, number] = [43, 76]

type Props = {
  page: PageState
  youtube: ReturnType<typeof useYoutubeTab>
  infer: InferFn | null
}

export const VideoSession = ({ page, youtube, infer }: Props) => {
  const { videoId, duration, semitones, status, isAd } = page
  const { clockRef, send, setAudioHandler } = youtube
  // The curve is a mutable buffer: the analyzer writes into it and the canvas reads it every frame.
  const curveRef = useRef<PitchCurve | null>(null)
  const [isCurveLoaded, setIsCurveLoaded] = useState(false)
  const [baseRange, setBaseRange] = useState(DEFAULT_RANGE)
  const [analyzed, setAnalyzed] = useState(0)
  const dirtyRef = useRef(false)

  const getTime = () => (clockRef.current ? clockTime(clockRef.current) : 0)
  const mic = useMicPitch({ getTime })

  // Load the cached curve for this video.
  useEffect(() => {
    if (!videoId) return
    let isCancelled = false
    void loadCurve(videoId, duration).then((curve) => {
      if (isCancelled) return
      curveRef.current = curve
      setIsCurveLoaded(true)
    })
    return () => {
      isCancelled = true
    }
  }, [videoId, duration])

  const analyzer = useMemo(
    () =>
      isCurveLoaded && infer && curveRef.current
        ? new StreamingPitchAnalyzer(curveRef.current, infer, () => {
            dirtyRef.current = true
          })
        : null,
    [isCurveLoaded, infer],
  )

  // Feed live audio from the YouTube tab into the analyzer.
  useEffect(() => {
    if (!analyzer) return
    setAudioHandler((message) => {
      if (message.videoId === videoId) analyzer.push(decodeSamples(message.samples), message.endTime, message.rate)
    })
    return () => setAudioHandler(null)
  }, [analyzer, videoId, setAudioHandler])

  // Save new pitch data, and refresh the visible range and progress.
  useEffect(() => {
    if (!videoId) return
    const save = () => {
      if (!dirtyRef.current || !curveRef.current) return
      dirtyRef.current = false
      void saveCurve(videoId, curveRef.current)
    }
    const refresh = () => {
      const curve = curveRef.current
      if (!curve) return
      setBaseRange(coverage(curve) > 0.02 ? curveRange(curve, 0, DEFAULT_RANGE) : DEFAULT_RANGE)
      setAnalyzed(coverage(curve))
    }
    refresh()
    const saveTimer = window.setInterval(save, SAVE_INTERVAL_MS)
    const rangeTimer = window.setInterval(refresh, RANGE_INTERVAL_MS)
    return () => {
      window.clearInterval(saveTimer)
      window.clearInterval(rangeTimer)
      save()
    }
  }, [videoId, isCurveLoaded])

  const range = useMemo<[number, number]>(() => [baseRange[0] + semitones, baseRange[1] + semitones], [baseRange, semitones])

  const setKey = (next: number) => send({ type: 'setKey', semitones: Math.max(-MAX_SEMITONES, Math.min(MAX_SEMITONES, next)) })

  const handleReanalyze = async () => {
    if (!videoId || !curveRef.current) return
    await clearCurve(videoId)
    curveRef.current.midi.fill(null)
    setAnalyzed(0)
  }

  const openMicPermission = () => void chrome.tabs.create({ url: chrome.runtime.getURL('/permission.html') })
  const isMicBlocked = mic.error !== null && /denied|not allowed|permission/i.test(mic.error)

  return (
    <section className="session">
      {status === 'idle' && (
        <button className="primary" onClick={() => send({ type: 'enable' })}>
          在這部影片啟用
        </button>
      )}
      {status === 'needs-click' && <p className="hint">請在 YouTube 播放器左上角按「點一下啟用 SingScope」。</p>}
      {status === 'error' && <p className="error">{page.error}</p>}

      {status === 'running' && (
        <>
          <div className="toolbar">
            <div className="key-control" aria-label="升降 key">
              <span>Key</span>
              <button onClick={() => setKey(semitones - 1)} disabled={semitones <= -MAX_SEMITONES} aria-label="降半音">
                −
              </button>
              <output>{semitones > 0 ? `+${semitones}` : semitones}</output>
              <button onClick={() => setKey(semitones + 1)} disabled={semitones >= MAX_SEMITONES} aria-label="升半音">
                +
              </button>
              {semitones !== 0 && (
                <button className="link" onClick={() => setKey(0)}>
                  還原
                </button>
              )}
            </div>
            <button className={mic.isListening ? 'active' : ''} onClick={mic.isListening ? mic.stop : mic.start}>
              {mic.isListening ? '關閉麥克風' : '開麥克風跟唱'}
            </button>
          </div>

          <div className="notes">
            {isAd && <span className="warning">廣告中：暫停分析，也不升降 key。</span>}
            {Math.abs(semitones) > QUALITY_LIMIT && <span className="warning">超過 ±{QUALITY_LIMIT} 個半音，音質會比較不自然。</span>}
            {!infer && <span>正在載入音高模型…</span>}
            {mic.isListening && <span>請戴耳機，麥克風才不會收到影片的聲音。</span>}
            {isMicBlocked && (
              <span className="error">
                側邊欄需要先授權麥克風。
                <button className="link" onClick={openMicPermission}>
                  開啟授權頁
                </button>
              </span>
            )}
            {mic.error && !isMicBlocked && <span className="error">無法使用麥克風：{mic.error}</span>}
          </div>

          {isCurveLoaded && curveRef.current && (
            <PitchCanvas
              getTime={getTime}
              range={range}
              songCurve={curveRef.current}
              semitoneOffset={semitones}
              userHistoryRef={mic.historyRef}
              windowSeconds={6}
              height={320}
            />
          )}

          <div className="footer">
            <span>已分析 {Math.round(analyzed * 100)}%（即時分析混音，準確度比上傳檔案低）</span>
            <button className="link" onClick={() => void handleReanalyze()}>
              重新分析這首
            </button>
          </div>

          <p className="legend">
            <span className="swatch song" /> 原唱
            <span className="swatch user" /> 你
            <span className="swatch on-pitch" /> 唱準
          </p>
        </>
      )}
    </section>
  )
}
