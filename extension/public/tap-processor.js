// AudioWorklet: mix to mono, resample to 16 kHz, and post chunks of 1600 samples (0.1 s).
// The graph puts a low-pass filter before this node, so plain linear interpolation is enough.
const TARGET_RATE = 16000
const CHUNK = 1600

class TapProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.step = sampleRate / TARGET_RATE
    this.position = 0
    this.previous = 0
    this.chunk = new Float32Array(CHUNK)
    this.filled = 0
  }

  process(inputs) {
    const channels = inputs[0]
    if (!channels || channels.length === 0) return true
    const length = channels[0].length
    for (let i = 0; i < length; i++) {
      let sample = 0
      for (let c = 0; c < channels.length; c++) sample += channels[c][i]
      sample /= channels.length
      // Emit every output sample that falls between the previous and this input sample.
      while (this.position <= 1) {
        this.chunk[this.filled++] = this.previous + (sample - this.previous) * this.position
        if (this.filled === CHUNK) {
          this.port.postMessage(this.chunk)
          this.chunk = new Float32Array(CHUNK)
          this.filled = 0
        }
        this.position += this.step
      }
      this.position -= 1
      this.previous = sample
    }
    return true
  }
}

registerProcessor('singscope-tap', TapProcessor)
