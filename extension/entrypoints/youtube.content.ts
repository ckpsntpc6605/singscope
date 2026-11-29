import type { SoundTouchNode } from '@soundtouchjs/audio-worklet'
import {
  PORT_NAME,
  encodeSamples,
  type AudioStatus,
  type ContentMessage,
  type PageState,
  type PanelMessage,
} from '../lib/protocol'
import { currentVideoId, findPlayer, findVideo, isAdShowing, NAVIGATE_EVENT, videoTitle } from '../lib/youtubeDom'

const CLOCK_INTERVAL_MS = 200
const LOW_PASS_HZ = 7000

const safeDisconnect = (from: AudioNode, to?: AudioNode) => {
  try {
    if (to) from.disconnect(to)
    else from.disconnect()
  } catch {
    // Already disconnected.
  }
}

type AudioGraph = {
  context: AudioContext
  video: HTMLVideoElement
  source: MediaElementAudioSourceNode
  shifter: SoundTouchNode
}

export default defineContentScript({
  matches: ['*://www.youtube.com/*'],
  main() {
    let graph: AudioGraph | null = null
    let status: AudioStatus = 'idle'
    let error: string | null = null
    let semitones = 0
    let port: chrome.runtime.Port | null = null
    let clickButton: HTMLButtonElement | null = null

    const send = (message: ContentMessage) => {
      try {
        port?.postMessage(message)
      } catch {
        port = null
      }
    }

    const pageState = (): PageState => {
      const video = findVideo()
      return {
        videoId: currentVideoId(),
        title: videoTitle(),
        duration: video && Number.isFinite(video.duration) ? video.duration : 0,
        isAd: isAdShowing(),
        status,
        error,
        semitones,
      }
    }

    const sendState = () => send({ type: 'state', state: pageState() })

    const sendClock = () => {
      const video = findVideo()
      if (!video) return
      send({
        type: 'clock',
        clock: { time: video.currentTime, paused: video.paused, rate: video.playbackRate, sentAt: Date.now() },
      })
    }

    /** semitones = 0 or ad playing → skip SoundTouch for the cleanest sound. */
    const routeAudio = () => {
      if (!graph) return
      const { context, source, shifter } = graph
      const shouldShift = semitones !== 0 && !isAdShowing()
      safeDisconnect(source, context.destination)
      safeDisconnect(source, shifter)
      safeDisconnect(shifter)
      shifter.pitchSemitones.setValueAtTime(semitones, context.currentTime)
      if (shouldShift) {
        source.connect(shifter)
        shifter.connect(context.destination)
      } else {
        source.connect(context.destination)
      }
    }

    const setStatus = (next: AudioStatus, message: string | null = null) => {
      status = next
      error = message
      if (next === 'needs-click') showClickButton()
      else hideClickButton()
      sendState()
    }

    const buildGraph = async (video: HTMLVideoElement): Promise<AudioGraph> => {
      const context = new AudioContext({ latencyHint: 'interactive' })
      if (context.state !== 'running') await context.resume().catch(() => undefined)
      // Connecting a <video> to Web Audio sends ALL its sound through our graph.
      // Only connect once the context runs, or the video goes silent.
      if (context.state !== 'running') {
        await context.close()
        throw new Error('needs-click')
      }
      // Imported here, not at the top: WXT loads this file in Node to read its config,
      // and SoundTouch needs AudioWorkletNode, which exists only in the browser.
      const { SoundTouchNode } = await import('@soundtouchjs/audio-worklet')
      await SoundTouchNode.register(context, chrome.runtime.getURL('/soundtouch-processor.js'))
      await context.audioWorklet.addModule(chrome.runtime.getURL('/tap-processor.js'))

      const source = context.createMediaElementSource(video)
      const shifter = new SoundTouchNode({ context })

      // Analysis branch: original pitch → low-pass → 16 kHz chunks.
      const lowPass1 = new BiquadFilterNode(context, { type: 'lowpass', frequency: LOW_PASS_HZ })
      const lowPass2 = new BiquadFilterNode(context, { type: 'lowpass', frequency: LOW_PASS_HZ })
      const tap = new AudioWorkletNode(context, 'singscope-tap')
      const silent = new GainNode(context, { gain: 0 })
      source.connect(lowPass1).connect(lowPass2).connect(tap).connect(silent).connect(context.destination)
      tap.port.onmessage = (event: MessageEvent<Float32Array>) => {
        const videoId = currentVideoId()
        if (!port || !videoId || video.paused || isAdShowing()) return
        send({ type: 'audio', videoId, samples: encodeSamples(event.data), endTime: video.currentTime, rate: video.playbackRate })
      }

      source.connect(context.destination)
      return { context, video, source, shifter }
    }

    const enable = async () => {
      const video = findVideo()
      if (!video) return setStatus('error', '找不到 YouTube 播放器。請打開一部影片。')
      if (graph?.video === video) return setStatus('running')
      try {
        graph = await buildGraph(video)
        routeAudio()
        setStatus('running')
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        if (message === 'needs-click') setStatus('needs-click')
        else setStatus('error', message)
      }
    }

    // A click on the page counts as user activation, so the AudioContext can start.
    const showClickButton = () => {
      const player = findPlayer()
      if (!player || clickButton?.isConnected) return
      clickButton = document.createElement('button')
      clickButton.textContent = '點一下啟用 SingScope'
      Object.assign(clickButton.style, {
        position: 'absolute', top: '12px', left: '12px', zIndex: '100', padding: '8px 14px',
        border: 'none', borderRadius: '8px', background: '#6ea8ff', color: '#0b1020',
        font: '600 14px system-ui, sans-serif', cursor: 'pointer',
      })
      clickButton.addEventListener('click', (event) => {
        event.stopPropagation()
        void enable()
      })
      player.appendChild(clickButton)
    }

    const hideClickButton = () => {
      clickButton?.remove()
      clickButton = null
    }

    chrome.runtime.onConnect.addListener((newPort) => {
      if (newPort.name !== PORT_NAME) return
      port = newPort
      port.onMessage.addListener((message: PanelMessage) => {
        if (message.type === 'enable') void enable()
        if (message.type === 'setKey') {
          semitones = message.semitones
          routeAudio()
          sendState()
        }
      })
      port.onDisconnect.addListener(() => {
        if (port === newPort) port = null
      })
      sendState()
      sendClock()
    })

    // YouTube keeps the page and swaps the video. Watch for a new <video> element and ads.
    let lastAd = false
    window.setInterval(() => {
      const video = findVideo()
      if (graph && video && video !== graph.video) {
        void graph.context.close()
        graph = null
        void enable()
      }
      const ad = isAdShowing()
      if (ad !== lastAd) {
        lastAd = ad
        routeAudio()
        sendState()
      }
      if (port) sendClock()
    }, CLOCK_INTERVAL_MS)

    for (const eventName of ['play', 'pause', 'seeked', 'ratechange', 'loadedmetadata']) {
      document.addEventListener(
        eventName,
        () => {
          sendClock()
          if (eventName === 'loadedmetadata') sendState()
        },
        true,
      )
    }
    document.addEventListener(NAVIGATE_EVENT, () => sendState())
  },
})
