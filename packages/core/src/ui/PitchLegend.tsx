type Props = {
  /** Short labels for narrow places such as the side panel. */
  isCompact?: boolean
}

const Swatch = ({ className }: { className: string }) => <span className={`inline-block w-3.5 rounded-sm ${className}`} />

export const PitchLegend = ({ isCompact = false }: Props) => (
  <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
    <span className="inline-flex items-center gap-1.5">
      <Swatch className="h-2 bg-accent" />
      {isCompact ? '原唱' : '原唱音高'}
    </span>
    <span className="inline-flex items-center gap-1.5">
      <Swatch className="h-1 bg-user" />
      {isCompact ? '你' : '你的音高'}
    </span>
    <span className="inline-flex items-center gap-1.5">
      <Swatch className="h-1 bg-good" />
      {isCompact ? '唱準' : '唱準了（差距 50 cents 內）'}
    </span>
  </p>
)
