import { useState } from 'react'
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

  return (
    <main className="mx-auto max-w-[1100px] px-4 pt-6 pb-12">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <h1 className="m-0 text-2xl font-bold tracking-wide">SingScope</h1>
        <Segmented options={TABS} value={tab} onChange={setTab} label="功能" />
      </header>
      {tab === 'song' ? <SongPage /> : <LiveTuner />}
    </main>
  )
}

export default App
