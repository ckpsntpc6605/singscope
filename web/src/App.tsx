import { useState } from 'react'
import { LiveTuner } from './features/live/LiveTuner'
import { SongPage } from './features/song/SongPage'

type Tab = 'live' | 'song'

const App = () => {
  const [tab, setTab] = useState<Tab>('song')

  return (
    <main>
      <header>
        <h1>SingScope</h1>
        <nav className="segmented">
          <button className={tab === 'song' ? 'active' : ''} onClick={() => setTab('song')}>
            歌曲練唱
          </button>
          <button className={tab === 'live' ? 'active' : ''} onClick={() => setTab('live')}>
            即時音高
          </button>
        </nav>
      </header>
      {tab === 'song' ? <SongPage /> : <LiveTuner />}
    </main>
  )
}

export default App
