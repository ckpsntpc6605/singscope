import {
  addSample,
  Button,
  createStats,
  curveRange,
  KeyControl,
  midiToName,
  PitchCanvas,
  PitchLegend,
  songMidiAt,
  SPOT_SECONDS,
  summarize,
  toNoteBars,
  useMicPitch,
  vocalRange,
  type PitchPoint,
} from '@singscope/core'
import { useMemo, useRef, useState } from 'react'
import { audioUrl, getErrorMessage, useSongPitch, type Song, type Track } from '../../api/songs'
import { Icon } from '../../components/Icon'
import { Panel } from '../../components/Panel'
import { Segmented } from '../../components/Segmented'
import { formatTime } from './formatTime'
import { PlayerBar } from './PlayerBar'
import { SongHeader } from './SongHeader'
import { StatCards } from './StatCards'

const MAX_SEMITONES = 12
/** Past this many semitones, pitch shifting starts to sound unnatural. */
const QUALITY_LIMIT = 4
/** The whole song curve is known, so keep the playhead near the left and show more of what comes next. */
const PLAYHEAD_RATIO = 0.15

const TRACKS: { value: Track; label: string }[] = [
  { value: 'mix', label: '原曲' },
  { value: 'instrumental', label: '伴奏' },
  { value: 'vocals', label: '只有人聲' },
]

export const SongSession = ({ song }: { song: Song }) => {
  const [track, setTrack] = useState<Track>('mix')
  const [semitones, setSemitones] = useState(0)
  const [isLoadingAudio, setIsLoadingAudio] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const audioRef = useRef<HTMLAudioElement>(null)
  // Where to continue after the audio source changes (new key or new track).
  const resumeRef = useRef<{ time: number; play: boolean } | null>(null)
  // Totals for this practice run. Mutated about 60 times a second, read on each render.
  const statsRef = useRef(createStats())
  const [, setStatsVersion] = useState(0)

  const pitch = useSongPitch(song.id, true)
  // Note bars, like a piano roll. Scores compare your pitch with the middle of each bar.
  const songCurve = useMemo(() => (pitch.data ? toNoteBars(pitch.data) : null), [pitch.data])
  const range = useMemo(() => (pitch.data ? curveRange(pitch.data, semitones) : null), [pitch.data, semitones])
  const voiceRange = useMemo(() => (pitch.data ? vocalRange(pitch.data) : null), [pitch.data])

  const getSongTime = () => audioRef.current?.currentTime ?? 0
  const targetAt = (time: number) => {
    const midi = songCurve ? songMidiAt(songCurve, time) : null
    return midi === null ? null : midi + semitones
  }

  const handleSample = (point: PitchPoint) => {
    // Count only while the song plays: a paused song would count the same moment again and again.
    if (audioRef.current?.paused !== false) return
    addSample(statsRef.current, point.time, point.midi, targetAt(point.time))
  }
  const mic = useMicPitch({ getTime: getSongTime, onSample: handleSample })

  const resetStats = () => {
    statsRef.current = createStats()
    setStatsVersion((version) => version + 1)
  }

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
    if (!audio) return
    setDuration(audio.duration)
    const resume = resumeRef.current
    if (!resume) return
    audio.currentTime = resume.time
    if (resume.play) void audio.play()
    resumeRef.current = null
  }

  const handleSeek = (time: number) => {
    const audio = audioRef.current
    if (!audio || !Number.isFinite(audio.duration)) return
    audio.currentTime = Math.min(Math.max(time, 0), audio.duration)
    setCurrentTime(audio.currentTime)
  }

  const togglePlay = () => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) void audio.play()
    else audio.pause()
  }

  const summary = summarize(statsRef.current)
  const current = mic.current ? { midi: mic.current.midi, target: targetAt(getSongTime()) } : null
  const details = [
    duration > 0 ? formatTime(duration) : null,
    voiceRange ? `音域 ${midiToName(voiceRange[0])}–${midiToName(voiceRange[1])}` : null,
  ].filter((fact): fact is string => fact !== null)

  return (
    <Panel>
      <SongHeader song={song} details={details} />
      <StatCards summary={summary} current={current} isListening={mic.isListening} onReset={resetStats} />

      {songCurve && range ? (
        <PitchCanvas
          getTime={getSongTime}
          range={range}
          songCurve={songCurve}
          songStyle="notes"
          semitoneOffset={semitones}
          userHistoryRef={mic.historyRef}
          height={400}
          playheadRatio={PLAYHEAD_RATIO}
          onSeek={handleSeek}
        />
      ) : (
        <div className="flex h-[400px] items-center justify-center rounded-lg border border-line text-muted">
          {pitch.isError ? <span className="text-danger">{getErrorMessage(pitch.error)}</span> : '載入音高曲線中…'}
        </div>
      )}

      <PlayerBar
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        onTogglePlay={togglePlay}
        onSeek={handleSeek}
        weakSpots={summary.weakSpots}
        spotSeconds={SPOT_SECONDS}
      >
        <Segmented options={TRACKS} value={track} onChange={(value) => changeSource({ track: value })} label="播放音軌" />
        <KeyControl semitones={semitones} onChange={handleKeyChange} max={MAX_SEMITONES} />
        <Button className="ml-auto flex items-center gap-2" isActive={mic.isListening} onClick={mic.isListening ? mic.stop : mic.start}>
          <Icon name="mic" className={mic.isListening ? 'text-user' : undefined} />
          {mic.isListening ? '關閉麥克風' : '開麥克風跟唱'}
        </Button>
      </PlayerBar>

      <div className="flex flex-col gap-1 text-[13px] text-muted empty:hidden">
        {Math.abs(semitones) > QUALITY_LIMIT && (
          <span className="text-warn">超過 ±{QUALITY_LIMIT} 個半音，音質會變得比較不自然。</span>
        )}
        {isLoadingAudio && semitones !== 0 && <span>正在產生升降 key 的音檔，第一次需要幾秒鐘…</span>}
        {mic.isListening && track !== 'instrumental' && <span>建議切到「伴奏」並戴耳機，麥克風才不會收到原唱。</span>}
        {mic.error && <span className="text-danger">無法使用麥克風：{mic.error}</span>}
        {summary.weakSpots.length > 0 && <span>進度條上的紅色區段是唱得比較不準的地方，點一下就能跳回去重練。</span>}
      </div>

      <PitchLegend />

      <audio
        ref={audioRef}
        src={audioUrl(song.id, track, semitones)}
        preload="auto"
        onLoadedMetadata={handleLoadedMetadata}
        onCanPlay={() => setIsLoadingAudio(false)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onError={() => {
          resumeRef.current = null
          setIsLoadingAudio(false)
        }}
        onSeeked={mic.clearHistory}
      />
    </Panel>
  )
}
