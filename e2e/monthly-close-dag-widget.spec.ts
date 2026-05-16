/**
 * 月结 DAG — 生成式 UI Widget 渲染测试
 *
 * 验证 show-widget 围栏在 DAG 版页面中通过 StreamingMessage + WidgetRenderer 正确渲染为 iframe。
 * 测试页面：/monthly-close-chat（DAG 版）
 */

import { test, expect } from './setup'

const DAG_URL = 'http://localhost:5173/monthly-close-chat'

test.describe('生成式 UI — Widget iframe 渲染', () => {

  test.beforeEach(async ({ page }) => {
    await fetch('http://localhost:3001/api/mc/reset', { method: 'POST' })
    await page.goto(DAG_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('初始化后公司列表渲染为 show-widget iframe', async ({ page }) => {
    // 点击初始化
    await page.getByTestId('dag-suggestion-init').click()
    await page.waitForTimeout(3000)

    // StreamingMessage 容器存在
    const container = page.getByTestId('streaming-message-container')
    await expect(container.first()).toBeVisible()

    // WidgetRenderer 出现（公司列表卡片）
    const widgetRenderer = page.locator('[data-testid^="widget-renderer-"]')
    await expect(widgetRenderer.first()).toBeVisible({ timeout: 5000 })

    // iframe 存在
    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    // iframe 内有公司数据
    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()
    const html = await frame!.locator('#__root').innerHTML()
    expect(html).toContain('C001')
    expect(html).toContain('杰瑞集团总部')
  })

  test('公司列表 iframe 内有可点击的"开始月结"按钮', async ({ page }) => {
    await page.getByTestId('dag-suggestion-init').click()
    await page.waitForTimeout(3000)

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible({ timeout: 5000 })

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()

    // 有可交互元素（onclick）
    const clickable = frame!.locator('[onclick]')
    const count = await clickable.count()
    expect(count).toBeGreaterThanOrEqual(4) // 4 家公司
  })

  test('启动月结后通知卡片渲染为 widget iframe', async ({ page }) => {
    // 初始化 + 启动
    await page.getByTestId('dag-suggestion-init').click()
    await page.waitForTimeout(2000)

    const input = page.getByTestId('dag-input')
    await input.fill('C001')
    await page.getByTestId('dag-send-btn').click()
    await page.waitForTimeout(4000)

    // 应该有多个 widget（公司列表 + Z10 决策卡片）
    const iframes = page.getByTestId('widget-iframe')
    const count = await iframes.count()
    expect(count).toBeGreaterThanOrEqual(2)

    // 最新的 iframe 应该包含 Z10 的数据
    const lastFrame = await iframes.last().contentFrame()
    expect(lastFrame).toBeTruthy()
    const html = await lastFrame!.locator('#__root').innerHTML()
    expect(html).toContain('Z10')
    expect(html).toContain('记账凭证录入')
  })

  test('Z10 决策卡片包含备注输入框和操作按钮', async ({ page }) => {
    await page.getByTestId('dag-suggestion-init').click()
    await page.waitForTimeout(2000)

    const input = page.getByTestId('dag-input')
    await input.fill('C001')
    await page.getByTestId('dag-send-btn').click()
    await page.waitForTimeout(4000)

    // 找到 Z10 的 widget iframe（最新的）
    const iframes = page.getByTestId('widget-iframe')
    const lastFrame = await iframes.last().contentFrame()
    expect(lastFrame).toBeTruthy()

    // 备注输入框
    const remarkInput = lastFrame!.locator('input[id^="remark-"]')
    await expect(remarkInput.first()).toBeVisible()

    // 操作按钮
    const buttons = lastFrame!.locator('button')
    const btnCount = await buttons.count()
    expect(btnCount).toBeGreaterThan(0)

    // 按钮文案
    const allText = await buttons.allTextContents()
    expect(allText.some(t => t.includes('确认完成') || t.includes('跳过'))).toBe(true)
  })

  test('Z10 卡片数据区包含凭证统计信息', async ({ page }) => {
    await page.getByTestId('dag-suggestion-init').click()
    await page.waitForTimeout(2000)

    const input = page.getByTestId('dag-input')
    await input.fill('C001')
    await page.getByTestId('dag-send-btn').click()
    await page.waitForTimeout(4000)

    const iframes = page.getByTestId('widget-iframe')
    const lastFrame = await iframes.last().contentFrame()
    expect(lastFrame).toBeTruthy()

    const html = await lastFrame!.locator('#__root').innerHTML()
    // Z10 的 mock 数据包含凭证数 156 和金额 12,450,000
    expect(html).toContain('156')
    expect(html).toContain('12,450,000')
  })
})
