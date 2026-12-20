import { useState } from 'react'
import { Icon } from './components/Icon'
import { Segmented } from './components/Segmented'
import { LiveTuner } from './features/live/LiveTuner'
import { SongPage } from './features/song/SongPage'

type Tab = 'live' | 'song'

const TABS: { value: Tab; label: string }[] = [
  { value: 'song', label: '歌曲練唱' },
  { value: 'live', label: '即時音高' },
]

const App = () => {
  const [tab, setTab] = useState<Tab>('song')
  // Kept here, so the chosen song stays chosen after a visit to the other tab.
  const [songId, setSongId] = useState<string | null>(null)

  return (
    <main className="mx-auto max-w-[1240px] px-4 pt-5 pb-12">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <h1 className="m-0 flex items-center gap-2.5 text-2xl font-bold tracking-wide">
          <span className="flex size-9 items-center justify-center rounded-xl bg-accent text-on-accent">
            <Icon name="mic" className="size-5" />
          </span>
          SingScope
        </h1>
        <Segmented options={TABS} value={tab} onChange={setTab} label="功能" />
      </header>
      {tab === 'song' ? <SongPage songId={songId} onSelect={setSongId} /> : <LiveTuner />}
    </main>
  )
}

export default App
