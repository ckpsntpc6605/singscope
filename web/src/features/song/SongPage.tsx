import { useState, type ChangeEvent } from 'react'
import { getErrorMessage, useSong, useSongs, useUploadSong, type SongStatus } from '../../api/songs'
import { SongSession } from './SongSession'

const STATUS_LABELS: Record<SongStatus, string> = {
  queued: '排隊中…',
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

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    upload.mutate(file, { onSuccess: (created) => setSongId(created.id) })
  }

  const status = song.data?.status

  return (
    <section className="panel">
      <div className="toolbar">
        <label className="button primary">
          {upload.isPending ? '上傳中…' : '匯入歌曲'}
          <input type="file" accept="audio/*" hidden onChange={handleFileChange} disabled={upload.isPending} />
        </label>
        {songs.data && songs.data.length > 0 && (
          <select value={songId ?? ''} onChange={(event) => setSongId(event.target.value || null)}>
            <option value="">選擇已匯入的歌曲</option>
            {songs.data.map((item) => (
              <option key={item.id} value={item.id}>
                {item.filename}
              </option>
            ))}
          </select>
        )}
        {upload.isError && <span className="error">{getErrorMessage(upload.error)}</span>}
        {songs.isError && <span className="error">連不到本機伺服器。請先啟動 server（見 README）。</span>}
      </div>

      {status && status !== 'ready' && (
        <div className={`status ${status === 'error' ? 'error' : ''}`}>
          <strong>{song.data?.filename}</strong>：{STATUS_LABELS[status]}
          {song.data?.error && <pre>{song.data.error}</pre>}
        </div>
      )}

      {/* key resets key, track and mic state when another song is chosen. */}
      {status === 'ready' && songId && <SongSession key={songId} songId={songId} />}

      {!songId && <p className="hint">匯入一首歌（mp3、m4a、wav、flac）。伺服器會分離人聲，畫出原唱的音高曲線。</p>}
    </section>
  )
}
