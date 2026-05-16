import { defineConfig } from '@playwright/test'

export default defineConfig({
  globalSetup: './e2e/global-setup.ts',
  testDir: './e2e',
  timeout: 30000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0, // 不重试，失败立即退出
  workers: 1,
  reporter: 'list',
  stopOnFirstFailure: true, // 遇到失败立即退出
  use: {
    trace: 'retain-on-failure', // 失败时保留 trace
    screenshot: 'only-on-failure',
    actionTimeout: 10000,
    navigationTimeout: 30000,
  },
  outputDir: 'test-results',
})
