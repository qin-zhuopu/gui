/**
 * 月结 DAG — 生成式 UI Widget 渲染测试
 *
 * 验证决策卡片通过 show-widget 围栏在 iframe 中正确渲染：
 * - 卡片数据区（节点标识、业务数据表格/清单）
 * - 决策输入区（备注输入框、操作按钮）
 *
 * 使用 /monthly-close-chat 页面（SSE token 流 + StreamingMessage + WidgetRenderer）
 *
 * 前置条件（由 global-setup.ts 自动检查）：
 *   Chrome CDP:9223 / 前端:5173 / 后端:3001
 */

import { test, expect } from './setup'

const CHAT_URL = 'http://localhost:5173/monthly-close-chat'

test.describe('月结 DAG — 决策卡片 Widget 渲染', () => {

  test.beforeEach(async ({ page }) => {
    // 重置后端状态
    await fetch('http://localhost:3001/api/mc/reset', { method: 'POST' })
    await page.goto(CHAT_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('输入"开始月结" → SSE 流返回 show-widget → iframe 渲染决策卡片', async ({ page }) => {
    // 发送消息触发月结流程
    const input = page.getByTestId('chat-input')
    await input.fill('开始月结')
    await page.getByTestId('chat-send-btn').click()

    // 等待 SSE 流完成
    await page.waitForTimeout(8000)

    // 验证 widget 渲染器出现
    const widgetRenderer = page.locator('[data-testid^="widget-renderer-"]')
    await expect(widgetRenderer.first()).toBeVisible({ timeout: 10000 })

    // 验证 iframe 存在
    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    // 进入 iframe 验证卡片内容
    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()

    // 验证 iframe 内有内容渲染
    const root = frame!.locator('#__root')
    await expect(root).toBeVisible()
    const html = await root.innerHTML()
    expect(html.length).toBeGreaterThan(50) // 有实质内容
  })

  test('决策卡片包含操作按钮（通过 iframe postMessage 交互）', async ({ page }) => {
    const input = page.getByTestId('chat-input')
    await input.fill('开始月结')
    await page.getByTestId('chat-send-btn').click()
    await page.waitForTimeout(8000)

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible({ timeout: 10000 })

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()

    // 验证有按钮存在
    const buttons = frame!.locator('button')
    const count = await buttons.count()
    expect(count).toBeGreaterThan(0)

    // 验证按钮文案（至少有"已完成"或"确认完成"或类似）
    const allText = await frame!.locator('button').allTextContents()
    const hasActionButton = allText.some(t =>
      t.includes('完成') || t.includes('跳过') || t.includes('重试') || t.includes('同意')
    )
    expect(hasActionButton).toBe(true)
  })

  test('决策卡片包含备注输入框', async ({ page }) => {
    const input = page.getByTestId('chat-input')
    await input.fill('开始月结')
    await page.getByTestId('chat-send-btn').click()
    await page.waitForTimeout(8000)

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible({ timeout: 10000 })

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()

    // 验证有备注输入框
    const remarkInput = frame!.locator('input[id^="remark-"]')
    await expect(remarkInput.first()).toBeVisible()

    // 验证 placeholder
    const placeholder = await remarkInput.first().getAttribute('placeholder')
    expect(placeholder).toBeTruthy()
    expect(placeholder).toContain('备注')
  })

  test('点击卡片按钮 → 触发 postMessage → 前端收到 action', async ({ page }) => {
    const input = page.getByTestId('chat-input')
    await input.fill('开始月结')
    await page.getByTestId('chat-send-btn').click()
    await page.waitForTimeout(8000)

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible({ timeout: 10000 })

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()

    // 点击第一个按钮
    const firstButton = frame!.locator('button').first()
    await expect(firstButton).toBeVisible()
    await firstButton.click()

    // 等待前端处理 postMessage 并发起新请求
    await page.waitForTimeout(3000)

    // 验证聊天区域有新消息（用户操作反馈）
    const chatScroll = page.getByTestId('chat-scroll')
    const msgCount = await chatScroll.locator('[data-testid^="msg-"]').count()
    expect(msgCount).toBeGreaterThan(2) // 至少有：用户消息 + AI 回复 + 操作反馈
  })
})

test.describe('月结 DAG — Widget 数据区内容验证', () => {

  test.beforeEach(async ({ page }) => {
    await fetch('http://localhost:3001/api/mc/reset', { method: 'POST' })
    await page.goto(CHAT_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('Z10 卡片数据区包含凭证统计信息', async ({ page }) => {
    const input = page.getByTestId('chat-input')
    await input.fill('开始月结')
    await page.getByTestId('chat-send-btn').click()
    await page.waitForTimeout(8000)

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible({ timeout: 10000 })

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()

    const content = await frame!.locator('#__root').innerHTML()

    // Z10 应该包含凭证数和金额
    expect(content).toContain('156')
    expect(content).toContain('12,450,000')
  })

  test('streaming-message-container testid 存在', async ({ page }) => {
    const input = page.getByTestId('chat-input')
    await input.fill('开始月结')
    await page.getByTestId('chat-send-btn').click()
    await page.waitForTimeout(8000)

    // StreamingMessage 组件的 testid
    const container = page.getByTestId('streaming-message-container')
    await expect(container.first()).toBeVisible()
  })
})
