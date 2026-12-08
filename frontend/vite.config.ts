import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      // During development, forward API calls to the FastAPI backend.
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
})
