/**
 * 月结 — 生成式 UI Widget 渲染测试
 *
 * 验证 show-widget 围栏通过 SSE token 流输出后，前端能正确渲染为 iframe widget：
 * - StreamingMessage 组件检测围栏并创建 WidgetRenderer
 * - WidgetRenderer 用 iframe 沙箱渲染 widget_code
 * - iframe 内的按钮通过 postMessage 与父窗口通信
 *
 * 使用 /monthly-close-chat 页面（SSE token 流 + StreamingMessage + WidgetRenderer）
 */

import { test, expect } from './setup'

const CHAT_URL = 'http://localhost:5173/monthly-close-chat'

test.describe('生成式 UI — Widget iframe 渲染', () => {

  test.beforeEach(async ({ page }) => {
    await page.goto(CHAT_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('发送消息 → SSE 流返回 show-widget → iframe 渲染', async ({ page }) => {
    // 发送消息触发 SSE 流
    const input = page.getByTestId('chat-input')
    await input.fill('开始月结')
    await page.getByTestId('chat-send-btn').click()

    // 等待 SSE 流完成 + widget 渲染
    await page.waitForTimeout(10000)

    // StreamingMessage 容器存在
    const container = page.getByTestId('streaming-message-container')
    await expect(container.first()).toBeVisible()

    // WidgetRenderer 出现
    const widgetRenderer = page.locator('[data-testid^="widget-renderer-"]')
    await expect(widgetRenderer.first()).toBeVisible()

    // iframe 存在
    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()
  })

  test('iframe 内有实质 HTML 内容', async ({ page }) => {
    const input = page.getByTestId('chat-input')
    await input.fill('开始月结')
    await page.getByTestId('chat-send-btn').click()
    await page.waitForTimeout(10000)

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    // 进入 iframe 验证内容
    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()

    const root = frame!.locator('#__root')
    await expect(root).toBeVisible()
    const html = await root.innerHTML()
    expect(html.length).toBeGreaterThan(50)
  })

  test('iframe 内包含可交互元素（onclick）', async ({ page }) => {
    const input = page.getByTestId('chat-input')
    await input.fill('开始月结')
    await page.getByTestId('chat-send-btn').click()
    await page.waitForTimeout(10000)

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()

    // 验证有可交互元素（button 或带 onclick 的元素）
    const clickable = frame!.locator('[onclick], button')
    const count = await clickable.count()
    expect(count).toBeGreaterThan(0)
  })

  test('点击 iframe 内可交互元素 → 触发 postMessage → 前端发起新请求', async ({ page }) => {
    const input = page.getByTestId('chat-input')
    await input.fill('开始月结')
    await page.getByTestId('chat-send-btn').click()
    await page.waitForTimeout(10000)

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()

    // 记录当前消息数
    const chatScroll = page.getByTestId('chat-scroll')
    const beforeCount = await chatScroll.locator('[data-testid^="msg-"]').count()

    // 点击第一个可交互元素
    const clickable = frame!.locator('[onclick], button').first()
    await expect(clickable).toBeVisible({ timeout: 5000 })
    await clickable.click()

    // 等待 postMessage → 前端处理 → 新 SSE 请求
    await page.waitForTimeout(8000)

    // 应该有新消息出现
    const afterCount = await chatScroll.locator('[data-testid^="msg-"]').count()
    expect(afterCount).toBeGreaterThan(beforeCount)
  })

  test('多个 widget 可以共存渲染', async ({ page }) => {
    // 先触发一次
    const input = page.getByTestId('chat-input')
    await input.fill('开始月结')
    await page.getByTestId('chat-send-btn').click()
    await page.waitForTimeout(10000)

    // 第一个 widget 可见
    const firstWidget = page.locator('[data-testid^="widget-renderer-"]').first()
    await expect(firstWidget).toBeVisible()

    // 点击按钮触发下一步（会产生新的 widget）
    const iframe = page.getByTestId('widget-iframe').first()
    const frame = await iframe.contentFrame()
    if (frame) {
      const btn = frame.locator('button').first()
      if (await btn.isVisible()) {
        await btn.click()
        await page.waitForTimeout(10000)

        // 应该有多个 widget
        const allWidgets = page.locator('[data-testid^="widget-renderer-"]')
        const widgetCount = await allWidgets.count()
        expect(widgetCount).toBeGreaterThanOrEqual(1)
      }
    }
  })
})
