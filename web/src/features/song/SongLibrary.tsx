import { Button, buttonClass, cn } from '@singscope/core'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { getErrorMessage, useHealth, useImportYoutube, useUploadSong, type Song } from '../../api/songs'
import { Icon } from '../../components/Icon'
import { STATUS_LABELS } from './status'

type Props = {
  songs: Song[]
  selectedId: string | null
  onSelect: (id: string) => void
  isLoadError: boolean
}

const inputClass =
  'w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-sm placeholder:text-muted focus:border-accent focus:outline-none'

/** The song list on the left: import, search, pick a song. */
export const SongLibrary = ({ songs, selectedId, onSelect, isLoadError }: Props) => {
  const [query, setQuery] = useState('')
  const [isImportOpen, setIsImportOpen] = useState(false)
  const visible = songs.filter((song) => song.filename.toLowerCase().includes(query.trim().toLowerCase()))

  const handleImported = (song: Song) => {
    onSelect(song.id)
    setIsImportOpen(false)
  }

  return (
    <aside className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]">
      <div className="flex items-center justify-between px-1">
        <h2 className="m-0 text-base font-semibold">我的歌單</h2>
        <button
          type="button"
          className={cn(
            'flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors',
            isImportOpen ? 'bg-surface text-fg' : 'bg-accent text-on-accent hover:brightness-110',
          )}
          onClick={() => setIsImportOpen(!isImportOpen)}
          aria-label={isImportOpen ? '關閉匯入' : '匯入歌曲'}
          aria-expanded={isImportOpen}
        >
          <Icon name={isImportOpen ? 'x' : 'plus'} />
        </button>
      </div>

      {isImportOpen && <ImportPanel onImported={handleImported} />}

      {songs.length > 0 && (
        <label className="relative block">
          <Icon name="search" className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input
            type="search"
            className={cn(inputClass, 'pl-9')}
            placeholder="搜尋歌名"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="搜尋歌名"
          />
        </label>
      )}

      <ul className="m-0 flex list-none flex-col gap-0.5 overflow-y-auto p-0">
        {visible.map((song) => (
          <li key={song.id}>
            <SongRow song={song} isSelected={song.id === selectedId} onSelect={() => onSelect(song.id)} />
          </li>
        ))}
      </ul>

      {isLoadError && <p className="m-0 px-1 text-sm text-danger">連不到本機伺服器。請先啟動 server（見 README）。</p>}
      {!isLoadError && songs.length === 0 && !isImportOpen && (
        <p className="m-0 px-1 text-sm text-muted">還沒有歌。按右上角的 + 匯入第一首。</p>
      )}
      {songs.length > 0 && visible.length === 0 && <p className="m-0 px-1 text-sm text-muted">沒有符合「{query}」的歌。</p>}
    </aside>
  )
}

const SongRow = ({ song, isSelected, onSelect }: { song: Song; isSelected: boolean; onSelect: () => void }) => {
  const isBusy = song.status !== 'ready' && song.status !== 'error'
  return (
    <button
      type="button"
      className={cn(
        'flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors',
        isSelected ? 'bg-selected' : 'hover:bg-surface',
      )}
      onClick={onSelect}
      aria-current={isSelected}
    >
      <Icon name={song.source?.type === 'youtube' ? 'youtube' : 'music'} className={isSelected ? 'text-accent' : 'text-muted'} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm">{song.filename}</span>
        {song.status !== 'ready' && (
          <span className={cn('truncate text-xs', song.status === 'error' ? 'text-danger' : 'text-accent', isBusy && 'animate-pulse')}>
            {STATUS_LABELS[song.status]}
          </span>
        )}
      </span>
    </button>
  )
}

/** Upload a file or paste a YouTube link. */
const ImportPanel = ({ onImported }: { onImported: (song: Song) => void }) => {
  const upload = useUploadSong()
  const health = useHealth()
  const importYoutube = useImportYoutube()
  const [youtubeUrl, setYoutubeUrl] = useState('')

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) upload.mutate(file, { onSuccess: onImported })
  }

  const handleYoutubeSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const url = youtubeUrl.trim()
    if (url) importYoutube.mutate(url, { onSuccess: onImported })
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-lg bg-surface/60 p-2.5">
      <label className={cn(buttonClass(), 'flex items-center justify-center gap-2', upload.isPending && 'opacity-60')}>
        <Icon name="upload" />
        {upload.isPending ? '上傳中…' : '選擇音檔'}
        <input type="file" accept="audio/*" hidden onChange={handleFileChange} disabled={upload.isPending} />
      </label>
      {upload.isError && <span className="text-xs text-danger">{getErrorMessage(upload.error)}</span>}

      {health.data?.youtube && (
        <form className="flex flex-col gap-2" onSubmit={handleYoutubeSubmit}>
          <input
            type="url"
            inputMode="url"
            className={inputClass}
            placeholder="https://youtu.be/…"
            value={youtubeUrl}
            onChange={(event) => setYoutubeUrl(event.target.value)}
            disabled={importYoutube.isPending}
            aria-label="YouTube 網址"
          />
          <Button type="submit" variant="primary" disabled={importYoutube.isPending || youtubeUrl.trim() === ''}>
            {importYoutube.isPending ? '讀取影片中…' : '從 YouTube 匯入'}
          </Button>
          {importYoutube.isError && <span className="text-xs text-danger">{getErrorMessage(importYoutube.error)}</span>}
        </form>
      )}
      <p className="m-0 text-xs text-muted">mp3、m4a、wav、flac 都可以。伺服器會分離人聲，畫出原唱的音高曲線。</p>
    </div>
  )
}
