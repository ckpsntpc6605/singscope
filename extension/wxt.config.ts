import tailwindcss from '@tailwindcss/vite'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { defineConfig } from 'wxt'

const require = createRequire(import.meta.url)
const ortDist = dirname(require.resolve('onnxruntime-web/ort-wasm-simd-threaded.wasm'))

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'SingScope for YouTube',
    description: '在 YouTube 上升降 key，並即時顯示人聲音高曲線。',
    permissions: ['sidePanel', 'storage', 'unlimitedStorage'],
    host_permissions: ['*://www.youtube.com/*'],
    action: { default_title: '開啟 SingScope 側邊欄' },
    // ONNX Runtime runs the pitch model as WebAssembly, which needs 'wasm-unsafe-eval'.
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
    },
    web_accessible_resources: [
      {
        // The YouTube page loads these two AudioWorklet files.
        resources: ['soundtouch-processor.js', 'tap-processor.js'],
        matches: ['*://www.youtube.com/*'],
      },
    ],
  },
  hooks: {
    // Copy files from node_modules into the extension, so nothing loads from the internet.
    'build:publicAssets': (_, assets) => {
      assets.push(
        { absoluteSrc: require.resolve('@soundtouchjs/audio-worklet/processor'), relativeDest: 'soundtouch-processor.js' },
        { absoluteSrc: join(ortDist, 'ort-wasm-simd-threaded.mjs'), relativeDest: 'ort/ort-wasm-simd-threaded.mjs' },
        { absoluteSrc: join(ortDist, 'ort-wasm-simd-threaded.wasm'), relativeDest: 'ort/ort-wasm-simd-threaded.wasm' },
      )
    },
  },
})
