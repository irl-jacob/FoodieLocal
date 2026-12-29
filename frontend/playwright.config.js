import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:3159'
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: {
    baseURL,
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: {
    command: 'npm run preview --prefix ../backend',
    env: { PORT: '3159' },
    url: baseURL + '/health',
    timeout: 120000,
  },
})
