import { test, expect, WAIT_TIME, DEMO_URL } from './setup'

test.describe('Widget 生成功能', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(DEMO_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('应该能生成并完整显示 widget', async ({ page }) => {
    const generateButton = page.getByTestId('generate-widget-chart')
    await generateButton.click()
    await page.waitForTimeout(12000)

    // 验证空状态消失，内容区域显示
    await expect(page.getByTestId('empty-state')).not.toBeVisible()
    await expect(page.getByTestId('content-area')).toBeVisible()

    // 验证 widget 渲染
    const widgetRenderer = page.getByTestId(/widget-renderer-.*/)
    await expect(widgetRenderer.first()).toBeVisible()

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    // 验证清空按钮现在可用
    await expect(page.getByTestId('clear-content-button')).toBeEnabled()

    await page.waitForTimeout(WAIT_TIME)
  })

  test('应该能清空并重新生成', async ({ page }) => {
    // 生成第一个 widget
    await page.getByTestId('generate-widget-chart').click()
    await page.waitForTimeout(12000)
    await expect(page.getByTestId('content-area')).toBeVisible()

    // 清空
    await page.getByTestId('clear-content-button').click()
    await expect(page.getByTestId('empty-state')).toBeVisible()
    await expect(page.getByTestId('clear-content-button')).toBeDisabled()

    // 生成第二个 widget
    await page.getByTestId('generate-widget-table').click()
    await page.waitForTimeout(12000)
    await expect(page.getByTestId('content-area')).toBeVisible()

    await page.waitForTimeout(WAIT_TIME)
  })
})
