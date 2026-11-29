import type { ReactNode } from 'react'

export const Panel = ({ children }: { children: ReactNode }) => (
  <section className="flex flex-col gap-3.5 rounded-xl border border-line bg-panel p-4">{children}</section>
)
