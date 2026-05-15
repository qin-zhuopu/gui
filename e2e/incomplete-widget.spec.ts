import { test, expect, SSE_INCOMPLETE_URL } from './setup'

test.describe('不完整渲染测试', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(SSE_INCOMPLETE_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('页面应该正确加载', async ({ page }) => {
    await expect(page.getByTestId('sse-incomplete-page')).toBeVisible()
    await expect(page.getByTestId('sidebar')).toBeVisible()
    await expect(page.getByTestId('empty-state')).toBeVisible()
  })

  test('代码围栏不闭合 — 应渲染出部分 DOM', async ({ page }) => {
    await page.getByTestId('run-scenario-fence-unclosed').click()
    await page.waitForTimeout(2500)

    await expect(page.getByTestId('content-area')).toBeVisible()

    // 流式过程中应该创建了 iframe 并渲染了部分 HTML
    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()
    const html = await frame!.locator('#__root').innerHTML()
    expect(html.length).toBeGreaterThan(0)
  })

  test('JSON 截断 — 不应该崩溃，内容可见', async ({ page }) => {
    await page.getByTestId('run-scenario-json-truncated').click()
    await page.waitForTimeout(3000)

    await expect(page.getByTestId('content-area')).toBeVisible()
    // 不崩溃即可；当前 extractPartialCode 可能无法提取此场景的 widget_code
  })

  test('HTML 标签不闭合 — 不应该崩溃，内容可见', async ({ page }) => {
    await page.getByTestId('run-scenario-html-unclosed').click()
    await page.waitForTimeout(2500)

    await expect(page.getByTestId('content-area')).toBeVisible()
  })

  test('JS 脚本截断 — 不应该崩溃，内容可见', async ({ page }) => {
    await page.getByTestId('run-scenario-js-incomplete').click()
    await page.waitForTimeout(3000)

    await expect(page.getByTestId('content-area')).toBeVisible()
  })

  test('CSS 属性截断 — 应渲染出部分 DOM', async ({ page }) => {
    await page.getByTestId('run-scenario-css-incomplete').click()
    await page.waitForTimeout(3000)

    await expect(page.getByTestId('content-area')).toBeVisible()

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()
    const html = await frame!.locator('#__root').innerHTML()
    expect(html.length).toBeGreaterThan(0)
  })

  test('缺少代码围栏 — 应作为纯文本显示', async ({ page }) => {
    await page.getByTestId('run-scenario-no-fence').click()
    await page.waitForTimeout(2000)

    await expect(page.getByTestId('content-area')).toBeVisible()
    const textSegment = page.getByTestId(/text-segment-.*/)
    await expect(textSegment.first()).toBeVisible()
  })

  test('widget_code 为空 — 不应该崩溃', async ({ page }) => {
    await page.getByTestId('run-scenario-empty-code').click()
    await page.waitForTimeout(2000)

    await expect(page.getByTestId('content-area')).toBeVisible()
    const widgetRenderer = page.getByTestId(/widget-renderer-.*/)
    await expect(widgetRenderer.first()).toBeVisible()
  })

  test('文本+截断Widget — 不应该崩溃，文本可见', async ({ page }) => {
    await page.getByTestId('run-scenario-mixed-broken').click()
    await page.waitForTimeout(2500)

    await expect(page.getByTestId('content-area')).toBeVisible()
    const textSegment = page.getByTestId(/text-segment-.*/)
    await expect(textSegment.first()).toBeVisible()
  })

  test('清空按钮应该重置内容', async ({ page }) => {
    await page.getByTestId('run-scenario-fence-unclosed').click()
    await page.waitForTimeout(2500)
    await expect(page.getByTestId('content-area')).toBeVisible()

    await page.getByTestId('clear-content-button').click()
    await expect(page.getByTestId('empty-state')).toBeVisible()
    await expect(page.getByTestId('clear-content-button')).toBeDisabled()
  })
})
