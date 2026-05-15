import { test, expect, SSE_INCOMPLETE_URL } from './setup'

test.describe('流式步骤演示', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(SSE_INCOMPLETE_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('页面应该正确加载', async ({ page }) => {
    await expect(page.getByTestId('sse-incomplete-page')).toBeVisible()
    await expect(page.getByTestId('sidebar')).toBeVisible()
    await expect(page.getByTestId('empty-state')).toBeVisible()
  })

  test('① 围栏开头 — 应显示内容区域', async ({ page }) => {
    await page.getByTestId('run-scenario-step1').click()
    await page.waitForTimeout(1000)

    await expect(page.getByTestId('content-area')).toBeVisible()
  })

  test('② 部分 JSON — 应显示内容区域', async ({ page }) => {
    await page.getByTestId('run-scenario-step2').click()
    await page.waitForTimeout(1500)

    await expect(page.getByTestId('content-area')).toBeVisible()
  })

  test('③ + CSS — 不崩溃（当前 JSON 不闭合，按完成态解析无 widget）', async ({ page }) => {
    await page.getByTestId('run-scenario-step3').click()
    await page.waitForTimeout(2000)

    await expect(page.getByTestId('content-area')).toBeVisible()
    // SSE 结束后 isStreaming=false，JSON 不闭合导致 parseAllShowWidgets 无法提取 widget
    // 这是当前实现的已知行为
  })

  test('④ + HTML — 不崩溃（同上，JSON 不闭合）', async ({ page }) => {
    await page.getByTestId('run-scenario-step4').click()
    await page.waitForTimeout(2000)

    await expect(page.getByTestId('content-area')).toBeVisible()
  })

  test('⑤ + JS — 应能交互计算', async ({ page }) => {
    await page.getByTestId('run-scenario-step5').click()
    await page.waitForTimeout(2000)

    await expect(page.getByTestId('content-area')).toBeVisible()

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()
    // 表单完整
    await expect(frame!.locator('#amount')).toBeVisible()
    await expect(frame!.locator('#rate')).toBeVisible()

    // 点击计算按钮，应有结果
    await frame!.locator('button').click()
    await page.waitForTimeout(500)
    const result = await frame!.locator('#result').textContent()
    expect(result).toContain('预计回报')
    expect(result).toContain('万元')
  })

  test('清空按钮应该重置内容', async ({ page }) => {
    await page.getByTestId('run-scenario-step3').click()
    await page.waitForTimeout(1500)
    await expect(page.getByTestId('content-area')).toBeVisible()

    await page.getByTestId('clear-content-button').click()
    await expect(page.getByTestId('empty-state')).toBeVisible()
    await expect(page.getByTestId('clear-content-button')).toBeDisabled()
  })
})
