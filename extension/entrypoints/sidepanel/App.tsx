import { useEffect, useState } from 'react'
import { loadCrepe, type InferFn } from '../../lib/crepe'
import { useYoutubeTab } from './useYoutubeTab'
import { VideoSession } from './VideoSession'

export const App = () => {
  const youtube = useYoutubeTab()
  const [infer, setInfer] = useState<InferFn | null>(null)
  const [modelError, setModelError] = useState<string | null>(null)

  // Load the pitch model once when the panel opens.
  useEffect(() => {
    loadCrepe()
      .then((fn) => setInfer(() => fn))
      .catch((err: unknown) => setModelError(err instanceof Error ? err.message : String(err)))
  }, [])

  const { page, connection } = youtube

  return (
    <main>
      <header>
        <h1>SingScope</h1>
        {page?.videoId && <p className="title">{page.title}</p>}
      </header>

      {modelError && <p className="error">音高模型載入失敗：{modelError}</p>}
      {connection === 'no-youtube' && <p className="hint">請在這個視窗打開一部 YouTube 影片。</p>}
      {connection === 'needs-reload' && <p className="hint">請重新整理 YouTube 分頁，SingScope 才能連上。</p>}
      {connection === 'connected' && page && !page.videoId && <p className="hint">請打開一部影片（網址有 /watch 的頁面）。</p>}

      {page?.videoId && page.duration > 0 && (
        // key: a new video gets a fresh curve, analyzer and mic state.
        <VideoSession key={page.videoId} page={page} youtube={youtube} infer={infer} />
      )}
    </main>
  )
}
