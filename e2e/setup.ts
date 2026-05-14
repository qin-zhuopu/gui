import { test as base, chromium } from '@playwright/test'

// 共享的 CDP 浏览器配置
const CDP_URL = 'http://localhost:9222'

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
export const DEMO_URL = 'http://localhost:5177/widget-demo'
