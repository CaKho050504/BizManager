import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  cacheDir: '.vite-cache',
  build: {
    outDir: 'dist-build',
    emptyOutDir: false,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5013',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:5013',
        changeOrigin: true,
      },
    },
  },
})
