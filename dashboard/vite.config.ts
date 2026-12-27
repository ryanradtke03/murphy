import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './', // so the built page works from any folder
  plugins: [react()],
})
