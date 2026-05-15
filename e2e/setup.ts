import { test as base, chromium } from '@playwright/test'
import 'dotenv/config'

const CDP_PORT = process.env.E2E_CDP_PORT || '9222'
const CDP_HOST = process.env.E2E_CDP_HOST || 'localhost'
const CDP_URL = `http://${CDP_HOST}:${CDP_PORT}`

const APP_HOST = process.env.E2E_APP_HOST || 'localhost'
const APP_PORT = process.env.E2E_APP_PORT || '5173'
const BASE_URL = `http://${APP_HOST}:${APP_PORT}`
const DEMO_URL = `${BASE_URL}/widget-demo`
const SSE_TEST_URL = `${BASE_URL}/sse-test`
const SSE_INCOMPLETE_URL = `${BASE_URL}/sse-incomplete`

const API_HOST = process.env.E2E_API_HOST || 'localhost'
const API_PORT = process.env.E2E_API_PORT || '3001'
const API_URL = `http://${API_HOST}:${API_PORT}/api`

export { DEMO_URL, API_URL, SSE_TEST_URL, SSE_INCOMPLETE_URL }
const MONTHLY_CLOSE_URL = `${BASE_URL}/monthly-close`
export { MONTHLY_CLOSE_URL }

export const test = base.extend<{
  page: any
}>({
  page: async ({ }, use) => {
    const browser = await chromium.connectOverCDP(CDP_URL)
    const context = browser.contexts()[0] || await browser.newContext()
    const page = context.pages()[0] || await context.newPage()

    await use(page)

    // 不关闭 browser，保持 CDP 连接
  }
})

export const expect = base.expect
export const WAIT_TIME = 1000
