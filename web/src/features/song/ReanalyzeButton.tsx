import { Button, cn } from '@singscope/core'
import { getErrorMessage, useReanalyzeSong } from '../../api/songs'
import { Icon } from '../../components/Icon'

/** Run the pitch analysis again, for songs analyzed before it changed. */
export const ReanalyzeButton = ({ songId, className }: { songId: string; className?: string }) => {
  const reanalyze = useReanalyzeSong()
  return (
    <div className={cn('flex flex-col items-end gap-1', className)}>
      <Button
        className="flex items-center gap-2"
        onClick={() => reanalyze.mutate(songId)}
        disabled={reanalyze.isPending}
        title="用最新的分析方式重新畫原唱音高，不用重新下載或分離人聲"
      >
        <Icon name="refresh" />
        {reanalyze.isPending ? '送出中…' : '重新分析音高'}
      </Button>
      {reanalyze.isError && <span className="text-xs text-danger">{getErrorMessage(reanalyze.error)}</span>}
    </div>
  )
}
