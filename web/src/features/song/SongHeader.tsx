import { Button } from '@singscope/core'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { getErrorMessage, thumbnailUrl, useRenameSong, type Song } from '../../api/songs'
import { Icon } from '../../components/Icon'
import { ReanalyzeButton } from './ReanalyzeButton'

type Props = {
  song: Song
  /** Extra facts under the title, such as length and vocal range. */
  details: string[]
}

/** Thumbnail, song name (click the pencil to rename) and a line of details. */
export const SongHeader = ({ song, details }: Props) => {
  const thumbnail = thumbnailUrl(song)
  const facts = [song.source?.type === 'youtube' ? 'YouTube' : '本機檔案', ...details]

  return (
    <div className="flex items-center gap-4">
      {thumbnail ? (
        <img src={thumbnail} alt="" className="h-[72px] w-32 shrink-0 rounded-lg bg-surface object-cover" />
      ) : (
        <div className="flex h-[72px] w-32 shrink-0 items-center justify-center rounded-lg bg-selected text-accent">
          <Icon name="music" className="size-7" />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <SongName song={song} />
        <span className="truncate text-sm text-muted">{facts.join(' · ')}</span>
      </div>
      <ReanalyzeButton songId={song.id} className="shrink-0 self-start" />
    </div>
  )
}

/** The name, or a field to rename it. Enter saves, Esc cancels. */
const SongName = ({ song }: { song: Song }) => {
  const rename = useRenameSong()
  const [draft, setDraft] = useState<string | null>(null)

  const cancel = () => {
    setDraft(null)
    rename.reset()
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = draft?.trim() ?? ''
    if (!name) return
    if (name === song.filename) return cancel()
    rename.mutate({ id: song.id, filename: name }, { onSuccess: () => setDraft(null) })
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') cancel()
  }

  if (draft === null) {
    return (
      <div className="flex min-w-0 items-center gap-1.5">
        <h2 className="m-0 truncate text-xl font-semibold" title={song.filename}>
          {song.filename}
        </h2>
        <button
          type="button"
          className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-fg"
          onClick={() => setDraft(song.filename)}
          aria-label="改名"
          title="改名"
        >
          <Icon name="pencil" />
        </button>
      </div>
    )
  }

  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={handleSubmit}>
      <input
        className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-base focus:border-accent focus:outline-none"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        // Select the old name, so typing replaces it.
        onFocus={(event) => event.currentTarget.select()}
        maxLength={200}
        disabled={rename.isPending}
        aria-label="歌名"
        autoFocus
      />
      <Button type="submit" variant="primary" disabled={rename.isPending || draft.trim() === ''}>
        {rename.isPending ? '儲存中…' : '儲存'}
      </Button>
      <Button onClick={cancel} disabled={rename.isPending}>
        取消
      </Button>
      {rename.isError && <span className="w-full text-sm text-danger">{getErrorMessage(rename.error)}</span>}
    </form>
  )
}
