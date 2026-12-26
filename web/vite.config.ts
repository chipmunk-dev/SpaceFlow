import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    port: 5173,
    watch: { usePolling: true, interval: 600 },
    fs: { strict: true },
  },
  build: {
    license: { fileName: 'THIRD-PARTY-NOTICES.txt' },
    outDir: mode === 'demo' ? 'dist' : 'dist-local',
    rolldownOptions: {
      input: mode === 'demo' ? ['index.html', 'portfolio/index.html'] : 'index.html',
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /\/three\/build\/three\.core\.js$/, priority: 2 },
            { name: 'three-webgl', test: /\/three\/build\/three\.module\.js$/, priority: 1 },
          ],
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
}))
