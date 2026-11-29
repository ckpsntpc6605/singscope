import { useCallback, useEffect, useRef, useState } from 'react'
import { PORT_NAME, type Clock, type ContentMessage, type PageState, type PanelMessage } from '../../lib/protocol'

type AudioMessage = Extract<ContentMessage, { type: 'audio' }>
type Connection = 'no-youtube' | 'connecting' | 'connected' | 'needs-reload'

const isYoutube = (url?: string) => url?.startsWith('https://www.youtube.com/') ?? false
const RETRY_MS = 1000
const MAX_RETRIES = 3

/** Connects to the SingScope content script in the active YouTube tab. */
export const useYoutubeTab = () => {
  const [tabId, setTabId] = useState<number | null>(null)
  const [page, setPage] = useState<PageState | null>(null)
  const [connection, setConnection] = useState<Connection>('no-youtube')
  const [attempt, setAttempt] = useState(0)
  const clockRef = useRef<Clock | null>(null)
  const portRef = useRef<chrome.runtime.Port | null>(null)
  const audioHandlerRef = useRef<((message: AudioMessage) => void) | null>(null)

  // A different tab starts with a fresh retry count.
  const [prevTabId, setPrevTabId] = useState(tabId)
  if (tabId !== prevTabId) {
    setPrevTabId(tabId)
    setAttempt(0)
  }

  // Follow the active tab.
  useEffect(() => {
    // For automated tests: sidepanel.html?tab=123 opens the panel as a page bound to one tab.
    const fixedTab = new URLSearchParams(location.search).get('tab')
    if (fixedTab !== null) {
      setTabId(Number(fixedTab))
      return
    }
    const update = async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      setTabId(tab?.id !== undefined && isYoutube(tab.url) ? tab.id : null)
    }
    const handleUpdated = (_: number, change: chrome.tabs.OnUpdatedInfo) => {
      if (change.url !== undefined || change.status === 'complete') void update()
    }
    void update()
    chrome.tabs.onActivated.addListener(update)
    chrome.tabs.onUpdated.addListener(handleUpdated)
    return () => {
      chrome.tabs.onActivated.removeListener(update)
      chrome.tabs.onUpdated.removeListener(handleUpdated)
    }
  }, [])

  // Open a port to the content script in that tab.
  useEffect(() => {
    if (tabId === null) {
      setConnection('no-youtube')
      setPage(null)
      return
    }
    setConnection('connecting')
    const port = chrome.tabs.connect(tabId, { name: PORT_NAME })
    let retry = 0
    portRef.current = port
    port.onMessage.addListener((message: ContentMessage) => {
      setConnection('connected')
      if (message.type === 'state') setPage(message.state)
      if (message.type === 'clock') clockRef.current = message.clock
      if (message.type === 'audio') audioHandlerRef.current?.(message)
    })
    port.onDisconnect.addListener(() => {
      portRef.current = null
      setPage(null)
      // A tab opened before the extension was installed has no content script: it needs a reload.
      if (attempt >= MAX_RETRIES) setConnection('needs-reload')
      else retry = window.setTimeout(() => setAttempt((n) => n + 1), RETRY_MS)
    })
    return () => {
      window.clearTimeout(retry)
      port.disconnect()
      portRef.current = null
    }
  }, [tabId, attempt])

  const send = useCallback((message: PanelMessage) => portRef.current?.postMessage(message), [])

  const setAudioHandler = useCallback((handler: ((message: AudioMessage) => void) | null) => {
    audioHandlerRef.current = handler
  }, [])

  return { connection, page, clockRef, send, setAudioHandler }
}
