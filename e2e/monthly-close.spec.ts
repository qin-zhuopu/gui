import { test, expect, WAIT_TIME, DEMO_URL } from './setup'

const MONTHLY_CLOSE_URL = DEMO_URL.replace('/widget-demo', '/monthly-close')

test.describe('财务月结页面', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(MONTHLY_CLOSE_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('应该正确加载页面', async ({ page }) => {
    await expect(page.getByTestId('monthly-close-page')).toBeVisible()
    await expect(page.getByTestId('page-header')).toBeVisible()
    await expect(page.getByTestId('page-title')).toHaveText('财务月结待办')
    await expect(page.getByTestId('sidebar')).toBeVisible()
    await expect(page.getByTestId('main-content')).toBeVisible()
    await page.waitForTimeout(WAIT_TIME)
  })

  test('应该显示获取月结待办按钮', async ({ page }) => {
    await expect(page.getByTestId('fetch-todos-button')).toBeVisible()
    await expect(page.getByTestId('action-list-card')).toBeVisible()
    await expect(page.getByTestId('info-card')).toBeVisible()
    await page.waitForTimeout(WAIT_TIME)
  })

  test('点击获取月结待办应该显示公司列表', async ({ page }) => {
    const fetchButton = page.getByTestId('fetch-todos-button')
    await fetchButton.click()

    // 等待流式生成完成
    await page.waitForTimeout(15000)

    // 验证空状态消失
    await expect(page.getByTestId('empty-state')).not.toBeVisible()

    // 验证内容区域显示
    await expect(page.getByTestId('content-area')).toBeVisible()

    // 验证 widget 渲染
    const widgetRenderer = page.getByTestId(/widget-renderer-.*/)
    await expect(widgetRenderer.first()).toBeVisible()

    // 验证 iframe（一个包含所有公司的列表）
    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    const frame = await iframe.first().contentFrame()
    expect(frame).toBeTruthy()

    // 验证列表中有3行（3家公司）
    const todoRows = frame!.locator('.todo-row')
    await expect(todoRows).toHaveCount(3)

    // 验证公司名称显示
    await expect(frame!.locator('text=上海科技有限公司')).toBeVisible()
    await expect(frame!.locator('text=北京商贸有限公司')).toBeVisible()
    await expect(frame!.locator('text=深圳制造企业')).toBeVisible()

    await page.waitForTimeout(WAIT_TIME)
  })

  test('应该能清空内容', async ({ page }) => {
    // 先获取待办
    await page.getByTestId('fetch-todos-button').click()
    await page.waitForTimeout(15000)
    await expect(page.getByTestId('content-area')).toBeVisible()

    // 清空
    await page.getByTestId('clear-content-button').click()
    await expect(page.getByTestId('empty-state')).toBeVisible()
    await expect(page.getByTestId('clear-content-button')).toBeDisabled()

    await page.waitForTimeout(WAIT_TIME)
  })
})
