import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    /*
     * Stamped into the service worker's registration URL.
     *
     * sw.js is hand-written and its bytes never change between deploys, so
     * without this the browser would see the same script, skip the update
     * check, and the "new version is ready" prompt would never appear. A
     * changed query string is enough to make it re-evaluate.
     */
    __BUILD_ID__: JSON.stringify(Date.now().toString(36)),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    open: false,
    proxy: {
      // Forward API calls to the backend during development so the browser
      // talks to "/api" same-origin (no CORS headaches).
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
})
