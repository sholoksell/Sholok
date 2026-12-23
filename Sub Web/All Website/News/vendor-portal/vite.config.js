import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The portal is served from the root of its own hostname. API calls go to /news-api (proxied by nginx to the News backend).
export default defineConfig({
  plugins: [react()],
  server: { port: 5174, proxy: { '/news-api': { target: process.env.VITE_PROXY_TARGET || 'http://127.0.0.1:5002', changeOrigin: true, rewrite: (p) => p.replace(/^\/news-api/, '') }, '/news-uploads': { target: process.env.VITE_PROXY_TARGET || 'http://127.0.0.1:5002', changeOrigin: true } } },
  build: { chunkSizeWarningLimit: 900 },
})
