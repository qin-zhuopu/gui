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

  test('步骤1 围栏开头 — 应显示内容区域', async ({ page }) => {
    await page.getByTestId('run-scenario-step1').click()
    await page.waitForTimeout(500)

    await expect(page.getByTestId('content-area')).toBeVisible()
    // 只有围栏开头，无 widget 渲染
  })

  test('步骤2 部分 JSON — 应显示内容区域', async ({ page }) => {
    await page.getByTestId('run-scenario-step2').click()
    await page.waitForTimeout(1000)

    await expect(page.getByTestId('content-area')).toBeVisible()
    // JSON 不完整但 isStreaming=true，extractPartialCode 尝试提取
  })

  test('步骤3 +CSS — 应渲染标题和第一个输入框（HTML 截断）', async ({ page }) => {
    await page.getByTestId('run-scenario-step3').click()
    await page.waitForTimeout(2000)

    await expect(page.getByTestId('content-area')).toBeVisible()

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()
    // CSS 已到位
    const html = await frame!.locator('#__root').innerHTML()
    expect(html).toContain('<style>')
    // 标题和第一个输入框完整
    await expect(frame!.locator('h3')).toBeVisible()
    await expect(frame!.locator('#amount')).toBeVisible()
    // 第二个输入框不存在（HTML 截断）
    await expect(frame!.locator('#rate')).not.toBeVisible()
  })

  test('步骤4 +HTML — 应渲染带样式的表单控件', async ({ page }) => {
    await page.getByTestId('run-scenario-step4').click()
    await page.waitForTimeout(2000)

    await expect(page.getByTestId('content-area')).toBeVisible()

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()
    await expect(frame!.locator('h3').last()).toBeVisible()
    await expect(frame!.locator('#amount')).toBeVisible()
    await expect(frame!.locator('#rate')).toBeVisible()
    await expect(frame!.locator('button')).toBeVisible()
  })

  test('步骤5 +JS — 应能交互计算', async ({ page }) => {
    await page.getByTestId('run-scenario-step5').click()
    // 等待打字完成 + finalize（isStreaming 变 false 后 finalize 需要 ~500ms）
    await page.waitForTimeout(5000)

    await expect(page.getByTestId('content-area')).toBeVisible()

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()
    await expect(frame!.locator('#amount').first()).toBeVisible()

    // 点击计算按钮，应有结果
    await frame!.locator('button').first().click()
    await page.waitForTimeout(1000)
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
