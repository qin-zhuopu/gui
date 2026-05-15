import { test, expect, SSE_TEST_URL } from './setup'

test.describe('完整渲染测试', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(SSE_TEST_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('页面应该正确加载', async ({ page }) => {
    await expect(page.getByTestId('sse-test-page')).toBeVisible()
    await expect(page.getByTestId('sidebar')).toBeVisible()
    await expect(page.getByTestId('main-content')).toBeVisible()
    await expect(page.getByTestId('empty-state')).toBeVisible()
    await expect(page.getByTestId('clear-content-button')).toBeDisabled()
  })

  test('完整图表 Widget 应该渲染 iframe', async ({ page }) => {
    await page.getByTestId('run-scenario-chart').click()

    // 等待流式输出完成
    await page.waitForTimeout(3000)

    await expect(page.getByTestId('content-area')).toBeVisible()
    await expect(page.getByTestId('streaming-message')).toBeVisible()

    // 应该有 widget renderer
    const widgetRenderer = page.getByTestId(/widget-renderer-.*/)
    await expect(widgetRenderer.first()).toBeVisible()

    // 应该有 iframe
    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    // iframe 内应该有 canvas
    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()
    await expect(frame!.locator('#salesChart')).toBeVisible()
  })

  test('完整表格 Widget 应该渲染', async ({ page }) => {
    await page.getByTestId('run-scenario-table').click()
    await page.waitForTimeout(2000)

    await expect(page.getByTestId('content-area')).toBeVisible()

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()
    // 表格应该有行
    const rows = frame!.locator('tr')
    await expect(rows).toHaveCount(4) // 1 header + 3 data rows
  })

  test('文本+Widget 混合应该同时显示文本和 widget', async ({ page }) => {
    await page.getByTestId('run-scenario-mixed').click()
    await page.waitForTimeout(3000)

    await expect(page.getByTestId('content-area')).toBeVisible()

    // 应该有文本段
    const textSegment = page.getByTestId(/text-segment-.*/)
    await expect(textSegment.first()).toBeVisible()

    // 应该有 widget
    const widgetRenderer = page.getByTestId(/widget-renderer-.*/)
    await expect(widgetRenderer.first()).toBeVisible()
  })

  test('多个 Widget 连续应该渲染多个 iframe', async ({ page }) => {
    await page.getByTestId('run-scenario-multi-widget').click()
    await page.waitForTimeout(3000)

    await expect(page.getByTestId('content-area')).toBeVisible()

    // 应该有两个 widget renderer
    const widgetRenderers = page.getByTestId(/widget-renderer-.*/)
    await expect(widgetRenderers).toHaveCount(2)

    // 两个 iframe
    const iframes = page.getByTestId('widget-iframe')
    await expect(iframes).toHaveCount(2)
  })

  test('清空按钮应该重置内容', async ({ page }) => {
    await page.getByTestId('run-scenario-chart').click()
    await page.waitForTimeout(2000)
    await expect(page.getByTestId('content-area')).toBeVisible()

    await page.getByTestId('clear-content-button').click()
    await expect(page.getByTestId('empty-state')).toBeVisible()
    await expect(page.getByTestId('clear-content-button')).toBeDisabled()
  })
})
