import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// /api/* goes to the local Python server on port 8000.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
