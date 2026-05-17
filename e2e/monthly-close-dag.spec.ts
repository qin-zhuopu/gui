/**
 * 月结 DAG 版 E2E 测试
 *
 * 前置条件（由 global-setup.ts 自动检查）：
 * 1. Chrome 以 --remote-debugging-port=9223 启动
 * 2. pnpm dev 前端已启动 (localhost:5173)
 * 3. server/npm run dev 后端已启动 (localhost:3001)
 *
 * 运行：npx playwright test e2e/monthly-close-dag.spec.ts
 */

import { test, expect } from './setup'

const DAG_URL = 'http://localhost:5173/monthly-close-chat'

test.describe('月结 DAG 版 — 页面加载', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(DAG_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('页面基本结构渲染正确', async ({ page }) => {
    // 根容器
    await expect(page.getByTestId('mc-dag-page')).toBeVisible()

    // Header
    await expect(page.getByTestId('dag-header')).toBeVisible()
    await expect(page.getByTestId('dag-title')).toHaveText('财务月结')
    await expect(page.getByTestId('dag-reset-btn')).toBeVisible()

    // 欢迎消息
    await expect(page.getByTestId('dag-welcome')).toBeVisible()

    // 消息区
    await expect(page.getByTestId('dag-messages')).toBeVisible()

    // 输入区
    await expect(page.getByTestId('dag-input-area')).toBeVisible()
    await expect(page.getByTestId('dag-input')).toBeVisible()
    await expect(page.getByTestId('dag-send-btn')).toBeVisible()

    // 建议按钮
    await expect(page.getByTestId('dag-suggestion-init')).toBeVisible()
  })
})

test.describe('月结 DAG 版 — 初始化流程', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(DAG_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('点击初始化按钮 → 显示公司列表', async ({ page }) => {
    // 点击"初始化月结任务"建议按钮
    await page.getByTestId('dag-suggestion-init').click()

    // 等待 AI 回复
    await page.waitForTimeout(2000)

    // 欢迎消息应消失（有新消息了）
    await expect(page.getByTestId('dag-welcome')).not.toBeVisible()

    // 应该有 AI 消息包含公司信息
    const messages = page.getByTestId('dag-messages')
    await expect(messages).toContainText('月结任务已初始化')

    // 公司列表在 show-widget iframe 中渲染
    const widgetIframe = page.getByTestId('widget-iframe')
    await expect(widgetIframe.first()).toBeVisible({ timeout: 5000 })
    const frame = await widgetIframe.first().contentFrame()
    expect(frame).toBeTruthy()
    const content = await frame!.locator('#__root').innerHTML()
    expect(content).toContain('C001')
    expect(content).toContain('C002')
    expect(content).toContain('C003')
    expect(content).toContain('C004')
  })

  test('输入"待办" → 触发初始化', async ({ page }) => {
    const input = page.getByTestId('dag-input')
    await input.fill('待办')
    await page.getByTestId('dag-send-btn').click()

    await page.waitForTimeout(2000)

    const messages = page.getByTestId('dag-messages')
    await expect(messages).toContainText('月结任务已初始化')
  })
})

test.describe('月结 DAG 版 — 完整工作流', () => {
  test.beforeEach(async ({ page }) => {
    // 重置后端状态，避免前一个测试的残留
    await fetch('http://localhost:3001/api/mc/reset', { method: 'POST' })

    await page.goto(DAG_URL)
    await page.waitForLoadState('domcontentloaded')

    // 先初始化
    await page.getByTestId('dag-suggestion-init').click()
    await page.waitForTimeout(2000)
  })

  test('输入公司编码 → 启动月结 → 收到 Z10 通知', async ({ page }) => {
    // 输入 C001
    const input = page.getByTestId('dag-input')
    await input.fill('C001')
    await page.getByTestId('dag-send-btn').click()

    // 等待后端 DAG 启动 + SSE 推送
    await page.waitForTimeout(3000)

    const messages = page.getByTestId('dag-messages')

    // 应该有启动消息
    await expect(messages).toContainText('杰瑞集团总部')

    // 应该收到 Z10 通知（pending_human）
    await expect(messages).toContainText('Z10')
    await expect(messages).toContainText('记账凭证录入')

    // 应该有操作按钮（在 iframe 内）
    const iframes = page.getByTestId('widget-iframe')
    const lastFrame = await iframes.last().contentFrame()
    const buttons = lastFrame!.locator('button')
    await expect(buttons.first()).toBeVisible()
  })

  test('确认 Z10 → Z11 异常通知 → 跳过 Z11 → Z12 通知', async ({ page }) => {
    // 启动 C001
    const input = page.getByTestId('dag-input')
    await input.fill('C001')
    await page.getByTestId('dag-send-btn').click()
    await page.waitForTimeout(3000)

    // 确认 Z10（通过 iframe 内按钮）
    let iframes = page.getByTestId('widget-iframe')
    let lastFrame = await iframes.last().contentFrame()
    await lastFrame!.locator('button:has-text("确认完成")').click()
    await page.waitForTimeout(2000)

    const messages = page.getByTestId('dag-messages')

    // Z11 应该出现异常通知
    await expect(messages).toContainText('Z11')
    await expect(messages).toContainText('凭证审核')

    // 跳过 Z11（通过 iframe 内按钮）
    iframes = page.getByTestId('widget-iframe')
    lastFrame = await iframes.last().contentFrame()
    await lastFrame!.locator('button:has-text("跳过")').click()
    await page.waitForTimeout(2000)

    // Z12 应该出现
    await expect(messages).toContainText('Z12')
    await expect(messages).toContainText('费用计提')
  })

  test('重置按钮清空所有状态', async ({ page }) => {
    // 启动 C001
    const input = page.getByTestId('dag-input')
    await input.fill('C001')
    await page.getByTestId('dag-send-btn').click()
    await page.waitForTimeout(3000)

    // 点击重置
    await page.getByTestId('dag-reset-btn').click()
    await page.waitForTimeout(1000)

    const messages = page.getByTestId('dag-messages')
    await expect(messages).toContainText('任务已重置')
  })
})

test.describe('月结 DAG 版 — SSE 连接状态', () => {
  test('页面加载后 SSE 连接建立', async ({ page }) => {
    await page.goto(DAG_URL)
    await page.waitForLoadState('domcontentloaded')

    // 等待 SSE 连接建立
    await page.waitForTimeout(2000)

    // 连接状态指示器应显示在线（绿色圆点）
    const status = page.locator('.conn-status.online')
    await expect(status).toBeVisible()
  })
})
