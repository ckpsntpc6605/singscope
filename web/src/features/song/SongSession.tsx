import { useMemo, useRef, useState } from 'react'
import { audioUrl, getErrorMessage, useSongPitch, type PitchCurve, type Track } from '../../api/songs'
import { PitchCanvas } from '../../components/PitchCanvas'
import { useMicPitch } from '../live/useMicPitch'

const MAX_SEMITONES = 12
/** Past this many semitones, pitch shifting starts to sound unnatural. */
const QUALITY_LIMIT = 4

const TRACKS: { value: Track; label: string }[] = [
  { value: 'mix', label: '原曲' },
  { value: 'instrumental', label: '伴奏' },
  { value: 'vocals', label: '只有人聲' },
]

/** Fit the screen to the song's vocal range, with some room above and below. */
const curveRange = (curve: PitchCurve, offset: number): [number, number] => {
  const voiced = curve.midi.filter((m): m is number => m !== null).sort((a, b) => a - b)
  if (voiced.length === 0) return [48, 72]
  const low = voiced[Math.floor(voiced.length * 0.01)]
  const high = voiced[Math.floor(voiced.length * 0.99)]
  return [Math.floor(low + offset) - 4, Math.ceil(high + offset) + 4]
}

export const SongSession = ({ songId }: { songId: string }) => {
  const [track, setTrack] = useState<Track>('mix')
  const [semitones, setSemitones] = useState(0)
  const [isLoadingAudio, setIsLoadingAudio] = useState(false)
  const audioRef = useRef<HTMLAudioElement>(null)
  // Where to continue after the audio source changes (new key or new track).
  const resumeRef = useRef<{ time: number; play: boolean } | null>(null)

  const pitch = useSongPitch(songId, true)
  const getSongTime = () => audioRef.current?.currentTime ?? 0
  const mic = useMicPitch({ getTime: getSongTime })

  const range = useMemo(() => (pitch.data ? curveRange(pitch.data, semitones) : null), [pitch.data, semitones])

  const changeSource = (next: { track?: Track; semitones?: number }) => {
    const audio = audioRef.current
    // Keep the first saved position while a new source is still loading
    // (during loading, currentTime is 0 and paused is true).
    if (audio && !resumeRef.current) resumeRef.current = { time: audio.currentTime, play: !audio.paused }
    setIsLoadingAudio(true)
    if (next.track !== undefined) setTrack(next.track)
    if (next.semitones !== undefined) setSemitones(next.semitones)
  }

  const shiftKey = (delta: number) => {
    const next = Math.max(-MAX_SEMITONES, Math.min(MAX_SEMITONES, semitones + delta))
    if (next !== semitones) changeSource({ semitones: next })
  }

  const handleLoadedMetadata = () => {
    const audio = audioRef.current
    const resume = resumeRef.current
    if (!audio || !resume) return
    audio.currentTime = resume.time
    if (resume.play) void audio.play()
    resumeRef.current = null
  }

  const handleSeeked = () => mic.clearHistory()

  return (
    <div className="session">
      <div className="toolbar">
        <div className="segmented" role="radiogroup" aria-label="播放音軌">
          {TRACKS.map((item) => (
            <button
              key={item.value}
              role="radio"
              aria-checked={track === item.value}
              className={track === item.value ? 'active' : ''}
              onClick={() => item.value !== track && changeSource({ track: item.value })}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="key-control" aria-label="升降 key">
          <span>Key</span>
          <button onClick={() => shiftKey(-1)} disabled={semitones <= -MAX_SEMITONES} aria-label="降半音">
            −
          </button>
          <output>{semitones > 0 ? `+${semitones}` : semitones}</output>
          <button onClick={() => shiftKey(1)} disabled={semitones >= MAX_SEMITONES} aria-label="升半音">
            +
          </button>
          {semitones !== 0 && (
            <button className="link" onClick={() => changeSource({ semitones: 0 })}>
              還原
            </button>
          )}
        </div>

        <button className={mic.isListening ? 'active' : ''} onClick={mic.isListening ? mic.stop : mic.start}>
          {mic.isListening ? '關閉麥克風' : '開麥克風跟唱'}
        </button>
      </div>

      <div className="notes">
        {Math.abs(semitones) > QUALITY_LIMIT && <span className="warning">超過 ±{QUALITY_LIMIT} 個半音，音質會變得比較不自然。</span>}
        {isLoadingAudio && semitones !== 0 && <span>正在產生升降 key 的音檔，第一次需要幾秒鐘…</span>}
        {mic.isListening && track !== 'instrumental' && <span>建議切到「伴奏」並戴耳機，麥克風才不會收到原唱。</span>}
        {mic.error && <span className="error">無法使用麥克風：{mic.error}</span>}
        {pitch.isError && <span className="error">{getErrorMessage(pitch.error)}</span>}
      </div>

      {pitch.data && range && (
        <PitchCanvas
          getTime={getSongTime}
          range={range}
          songCurve={pitch.data}
          semitoneOffset={semitones}
          userHistoryRef={mic.historyRef}
          height={420}
        />
      )}

      <audio
        ref={audioRef}
        src={audioUrl(songId, track, semitones)}
        controls
        preload="auto"
        onLoadedMetadata={handleLoadedMetadata}
        onCanPlay={() => setIsLoadingAudio(false)}
        onError={() => {
          resumeRef.current = null
          setIsLoadingAudio(false)
        }}
        onSeeked={handleSeeked}
      />

      <p className="legend">
        <span className="swatch song" /> 原唱音高
        <span className="swatch user" /> 你的音高
        <span className="swatch on-pitch" /> 唱準了（差距 50 cents 內）
      </p>
    </div>
  )
}
