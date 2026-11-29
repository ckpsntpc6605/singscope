import { useEffect, useState, type ReactNode } from 'react'
import { loadCrepe, type InferFn } from '../../lib/crepe'
import { useYoutubeTab } from './useYoutubeTab'
import { VideoSession } from './VideoSession'

const Hint = ({ children }: { children: ReactNode }) => <p className="m-0 text-sm text-muted">{children}</p>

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
    <main className="flex flex-col gap-3 p-4">
      <header>
        <h1 className="m-0 text-lg font-bold">SingScope</h1>
        {page?.videoId && <p className="mt-1 mb-0 truncate text-[13px] text-muted">{page.title}</p>}
      </header>

      {modelError && <p className="m-0 text-[13px] text-danger">音高模型載入失敗：{modelError}</p>}
      {connection === 'no-youtube' && <Hint>請在這個視窗打開一部 YouTube 影片。</Hint>}
      {connection === 'needs-reload' && <Hint>請重新整理 YouTube 分頁，SingScope 才能連上。</Hint>}
      {connection === 'connected' && page && !page.videoId && <Hint>請打開一部影片（網址有 /watch 的頁面）。</Hint>}

      {page?.videoId && page.duration > 0 && (
        // key: a new video gets a fresh curve, analyzer and mic state.
        <VideoSession key={page.videoId} page={page} youtube={youtube} infer={infer} />
      )}
    </main>
  )
}
