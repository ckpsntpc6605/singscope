import type { SongStatus } from '../../api/songs'

export const STATUS_LABELS: Record<SongStatus, string> = {
  queued: '排隊中…',
  downloading: '正在從 YouTube 下載音訊…',
  converting: '轉檔中…',
  separating: '正在分離人聲（約 1～3 分鐘）…',
  analyzing: '正在分析人聲音高…',
  ready: '完成',
  error: '處理失敗',
}
