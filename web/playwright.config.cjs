const { defineConfig } = require('playwright/test')

module.exports = defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 12000 },
  reporter: 'list',
  use: {
    // Keep every write on the disposable QA stack, away from the development database.
    baseURL: 'http://127.0.0.1:18088',
    browserName: 'chromium',
    channel: process.env.PW_CHANNEL || undefined,
    viewport: { width: 1440, height: 940 },
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
  },
})
