import { Button, buttonClass, cn } from '@singscope/core'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import {
  getErrorMessage,
  useHealth,
  useImportYoutube,
  useSong,
  useSongs,
  useUploadSong,
  type SongStatus,
} from '../../api/songs'
import { Panel } from '../../components/Panel'
import { SongSession } from './SongSession'

const STATUS_LABELS: Record<SongStatus, string> = {
  queued: '排隊中…',
  downloading: '正在從 YouTube 下載音訊…',
  converting: '轉檔中…',
  separating: '正在分離人聲（約 1～3 分鐘）…',
  analyzing: '正在分析人聲音高…',
  ready: '完成',
  error: '處理失敗',
}

export const SongPage = () => {
  const [songId, setSongId] = useState<string | null>(null)
  const songs = useSongs()
  const song = useSong(songId)
  const upload = useUploadSong()
  const health = useHealth()
  const importYoutube = useImportYoutube()
  const [youtubeUrl, setYoutubeUrl] = useState('')

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    upload.mutate(file, { onSuccess: (created) => setSongId(created.id) })
  }

  const handleYoutubeSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const url = youtubeUrl.trim()
    if (!url) return
    importYoutube.mutate(url, {
      onSuccess: (created) => {
        setSongId(created.id)
        setYoutubeUrl('')
      },
    })
  }

  const status = song.data?.status

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3">
        <label className={cn(buttonClass('primary'), upload.isPending && 'opacity-60')}>
          {upload.isPending ? '上傳中…' : '匯入歌曲'}
          <input type="file" accept="audio/*" hidden onChange={handleFileChange} disabled={upload.isPending} />
        </label>
        {songs.data && songs.data.length > 0 && (
          <select
            className={buttonClass()}
            value={songId ?? ''}
            onChange={(event) => setSongId(event.target.value || null)}
          >
            <option value="">選擇已匯入的歌曲</option>
            {songs.data.map((item) => (
              <option key={item.id} value={item.id}>
                {item.source?.type === 'youtube' ? `YouTube · ${item.filename}` : item.filename}
              </option>
            ))}
          </select>
        )}
        {upload.isError && <span className="text-sm text-danger">{getErrorMessage(upload.error)}</span>}
      </div>

      {health.data?.youtube && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={handleYoutubeSubmit}>
          <input
            type="url"
            inputMode="url"
            className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm placeholder:text-muted focus:border-accent focus:outline-none"
            placeholder="貼上 YouTube 網址，例如 https://youtu.be/…"
            value={youtubeUrl}
            onChange={(event) => setYoutubeUrl(event.target.value)}
            disabled={importYoutube.isPending}
            aria-label="YouTube 網址"
          />
          <Button type="submit" disabled={importYoutube.isPending || youtubeUrl.trim() === ''}>
            {importYoutube.isPending ? '讀取影片中…' : '從 YouTube 匯入'}
          </Button>
          {importYoutube.isError && (
            <span className="w-full text-sm text-danger">{getErrorMessage(importYoutube.error)}</span>
          )}
        </form>
      )}

      <div className="empty:hidden">
        {songs.isError && <span className="text-sm text-danger">連不到本機伺服器。請先啟動 server（見 README）。</span>}
      </div>

      {status && status !== 'ready' && (
        <div className={cn('rounded-lg bg-surface p-3', status === 'error' && 'text-danger')}>
          <strong>{song.data?.filename}</strong>：{STATUS_LABELS[status]}
          {song.data?.error && <pre className="mt-2 mb-0 text-xs whitespace-pre-wrap text-muted">{song.data.error}</pre>}
        </div>
      )}

      {/* key resets key, track and mic state when another song is chosen. */}
      {status === 'ready' && songId && <SongSession key={songId} songId={songId} />}

      {!songId && (
        <p className="m-0 text-muted">
          {health.data?.youtube ? '匯入一首歌或貼上 YouTube 網址。' : '匯入一首歌（mp3、m4a、wav、flac）。'}
          伺服器會分離人聲，畫出原唱的音高曲線。
        </p>
      )}
    </Panel>
  )
}
