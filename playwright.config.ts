import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.PIXEL_TEST_URL ?? 'http://127.0.0.1:4173'
export default defineConfig({
  testDir: './tests/e2e',
  use: {
    ...devices['Desktop Chrome'], baseURL, viewport: { width: 1366, height: 768 },
    launchOptions: { executablePath: process.env.PIXEL_CHROMIUM_PATH },
  },
  workers: 2,
  webServer: process.env.PIXEL_TEST_URL ? undefined : {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
})
