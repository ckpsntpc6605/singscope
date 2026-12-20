import { cn, midiToName, ON_PITCH, type StatsSummary } from '@singscope/core'

type Props = {
  summary: StatsSummary
  /** The note you sing now, and the song's note at the same moment. */
  current: { midi: number; target: number | null } | null
  isListening: boolean
  onReset: () => void
}

const accuracyColor = (accuracy: number) => (accuracy >= 0.7 ? 'text-good' : accuracy >= 0.4 ? 'text-warn' : 'text-danger')

const offsetNote = (cents: number) => (Math.abs(cents) < 10 ? '音準很穩' : cents > 0 ? '整體偏高' : '整體偏低')

/** Four numbers about this practice run. */
export const StatCards = ({ summary, current, isListening, onReset }: Props) => {
  const { accuracy, averageOffset, highest } = summary
  const hasData = accuracy !== null
  const isOnPitch = current !== null && current.target !== null && Math.abs(current.midi - current.target) <= ON_PITCH

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <Card label="準確率" value={hasData ? `${Math.round(accuracy * 100)}%` : '—'} valueClass={hasData ? accuracyColor(accuracy) : undefined}>
          {hasData ? '差距 50 cents 內算唱準' : isListening ? '播放歌曲並跟著唱' : '開麥克風跟唱後開始計算'}
        </Card>
        <Card label="目前音" value={current ? midiToName(current.midi) : '—'} valueClass={isOnPitch ? 'text-good' : current ? 'text-user' : undefined}>
          {current?.target != null ? (isOnPitch ? '跟原唱一樣' : `原唱是 ${midiToName(current.target)}`) : isListening ? '請唱一個音…' : '麥克風還沒開'}
        </Card>
        <Card
          label="平均偏差"
          value={averageOffset === null ? '—' : `${averageOffset > 0 ? '+' : ''}${averageOffset}¢`}
        >
          {averageOffset === null ? '跟原唱差幾 cents' : offsetNote(averageOffset)}
        </Card>
        <Card label="最高音" value={highest === null ? '—' : midiToName(highest)}>
          唱到最高且穩住的音
        </Card>
      </div>
      {hasData && (
        <button type="button" className="cursor-pointer self-end text-xs text-muted hover:text-fg" onClick={onReset}>
          重新計算
        </button>
      )}
    </div>
  )
}

const Card = ({ label, value, valueClass, children }: { label: string; value: string; valueClass?: string; children: string }) => (
  <div className="flex flex-col gap-0.5 rounded-xl bg-surface/70 px-3.5 py-3">
    <span className="text-xs text-muted">{label}</span>
    <span className={cn('text-2xl leading-tight font-semibold tabular-nums', valueClass)}>{value}</span>
    <span className="truncate text-xs text-muted">{children}</span>
  </div>
)
