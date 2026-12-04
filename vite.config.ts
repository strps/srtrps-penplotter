import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // the Theatre.js studio alone is ~1 MB
  build: { chunkSizeWarningLimit: 1500 },
})
