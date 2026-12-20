import { cn } from '@singscope/core'
import { useSongs } from '../../api/songs'
import { Panel } from '../../components/Panel'
import { ReanalyzeButton } from './ReanalyzeButton'
import { SongLibrary } from './SongLibrary'
import { SongSession } from './SongSession'
import { STATUS_LABELS } from './status'

type Props = {
  songId: string | null
  onSelect: (id: string) => void
}

export const SongPage = ({ songId, onSelect }: Props) => {
  const songs = useSongs()
  const song = songs.data?.find((item) => item.id === songId)

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      <SongLibrary songs={songs.data ?? []} selectedId={songId} onSelect={onSelect} isLoadError={songs.isError} />

      {song?.status === 'ready' ? (
        // key resets key, track, mic and stats when another song is chosen.
        <SongSession key={song.id} song={song} />
      ) : (
        <Panel>
          {song ? (
            <div className={cn('flex flex-col gap-2', song.status === 'error' && 'text-danger')}>
              <strong className="text-lg">{song.filename}</strong>
              <span className={cn(song.status !== 'error' && 'animate-pulse text-accent')}>{STATUS_LABELS[song.status]}</span>
              {song.error && <pre className="m-0 text-xs whitespace-pre-wrap text-muted">{song.error}</pre>}
              {song.status === 'error' && <ReanalyzeButton songId={song.id} className="items-start" />}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-16 text-center">
              <strong className="text-lg">選一首歌開始練唱</strong>
              <span className="text-muted">從歌單挑一首，或按 + 匯入新歌。</span>
            </div>
          )}
        </Panel>
      )}
    </div>
  )
}
