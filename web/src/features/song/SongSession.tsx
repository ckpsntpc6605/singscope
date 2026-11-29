import { Button, curveRange, KeyControl, PitchCanvas, PitchLegend, useMicPitch } from '@singscope/core'
import { useMemo, useRef, useState } from 'react'
import { audioUrl, getErrorMessage, useSongPitch, type Track } from '../../api/songs'
import { Segmented } from '../../components/Segmented'

const MAX_SEMITONES = 12
/** Past this many semitones, pitch shifting starts to sound unnatural. */
const QUALITY_LIMIT = 4

const TRACKS: { value: Track; label: string }[] = [
  { value: 'mix', label: '原曲' },
  { value: 'instrumental', label: '伴奏' },
  { value: 'vocals', label: '只有人聲' },
]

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

  const handleKeyChange = (next: number) => {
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
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented options={TRACKS} value={track} onChange={(value) => changeSource({ track: value })} label="播放音軌" />
        <KeyControl semitones={semitones} onChange={handleKeyChange} max={MAX_SEMITONES} />
        <Button isActive={mic.isListening} onClick={mic.isListening ? mic.stop : mic.start}>
          {mic.isListening ? '關閉麥克風' : '開麥克風跟唱'}
        </Button>
      </div>

      <div className="flex flex-col gap-1 text-[13px] text-muted empty:hidden">
        {Math.abs(semitones) > QUALITY_LIMIT && (
          <span className="text-warn">超過 ±{QUALITY_LIMIT} 個半音，音質會變得比較不自然。</span>
        )}
        {isLoadingAudio && semitones !== 0 && <span>正在產生升降 key 的音檔，第一次需要幾秒鐘…</span>}
        {mic.isListening && track !== 'instrumental' && <span>建議切到「伴奏」並戴耳機，麥克風才不會收到原唱。</span>}
        {mic.error && <span className="text-danger">無法使用麥克風：{mic.error}</span>}
        {pitch.isError && <span className="text-danger">{getErrorMessage(pitch.error)}</span>}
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
        className="w-full"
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

      <PitchLegend />
    </div>
  )
}
