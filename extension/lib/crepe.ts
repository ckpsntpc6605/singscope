/** CREPE pitch model helpers. The decode logic mirrors server/scripts/export_crepe_onnx.py. */

export const CREPE_RATE = 16000
export const WINDOW = 1024
export const BINS = 360
const CENTS_OFFSET = 1997.3794084376191
const FMIN = 60
const FMAX = 1100

const CENTS_OF_BIN = Float64Array.from({ length: BINS }, (_, b) => 20 * b + CENTS_OFFSET)
const HZ_OF_BIN = CENTS_OF_BIN.map((cents) => 10 * 2 ** (cents / 1200))
const FIRST_BIN = HZ_OF_BIN.findIndex((hz) => hz >= FMIN)
const LAST_BIN = HZ_OF_BIN.findLastIndex((hz) => hz <= FMAX)

/** Mean-center a frame and scale it to unit standard deviation (what the model expects). */
export const normalizeFrame = (frame: Float32Array) => {
  let mean = 0
  for (let i = 0; i < frame.length; i++) mean += frame[i]
  mean /= frame.length
  let variance = 0
  for (let i = 0; i < frame.length; i++) variance += (frame[i] - mean) ** 2
  const std = Math.max(Math.sqrt(variance / frame.length), 1e-10)
  for (let i = 0; i < frame.length; i++) frame[i] = (frame[i] - mean) / std
}

export const frameDb = (frame: Float32Array) => {
  let sum = 0
  for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i]
  return 10 * Math.log10(sum / frame.length + 1e-12)
}

/** Weighted average of the bins around the peak. Returns Hz and the peak value (periodicity). */
export const decodeFrame = (probs: Float32Array, offset = 0) => {
  let peak = FIRST_BIN
  for (let b = FIRST_BIN; b <= LAST_BIN; b++) if (probs[offset + b] > probs[offset + peak]) peak = b
  const low = Math.max(FIRST_BIN, peak - 4)
  const high = Math.min(LAST_BIN, peak + 4)
  let weight = 0
  let cents = 0
  for (let b = low; b <= high; b++) {
    weight += probs[offset + b]
    cents += probs[offset + b] * CENTS_OF_BIN[b]
  }
  return { hz: 10 * 2 ** (cents / weight / 1200), periodicity: probs[offset + peak] }
}

export type InferFn = (frames: Float32Array, count: number) => Promise<Float32Array>

/** Load the ONNX model with ONNX Runtime Web (WASM, one thread). Runs in the side panel. */
export const loadCrepe = async (): Promise<InferFn> => {
  const ort = await import('onnxruntime-web/wasm')
  ort.env.wasm.wasmPaths = chrome.runtime.getURL('/ort/')
  ort.env.wasm.numThreads = 1
  const session = await ort.InferenceSession.create(chrome.runtime.getURL('/models/crepe-tiny.onnx'), {
    executionProviders: ['wasm'],
  })
  return async (frames, count) => {
    const input = new ort.Tensor('float32', frames.subarray(0, count * WINDOW), [count, WINDOW])
    const output = await session.run({ frames: input })
    return output.probabilities.data as Float32Array
  }
}
