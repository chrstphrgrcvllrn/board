import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Served from https://<user>.github.io/board/ on GitHub Pages
export default defineConfig({
  base: '/board/',
  plugins: [react()],
})
