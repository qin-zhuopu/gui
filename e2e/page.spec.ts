import { test, expect, WAIT_TIME, DEMO_URL } from './setup'

test.describe('页面基础功能', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(DEMO_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('应该正确加载页面并显示所有元素', async ({ page }) => {
    // 页面标题和容器
    await expect(page.getByTestId('widget-demo-page')).toBeVisible()
    await expect(page.getByTestId('page-header')).toBeVisible()
    await expect(page.getByTestId('page-title')).toHaveText('生成式 UI Widget 系统')

    // 侧边栏和主内容区
    await expect(page.getByTestId('sidebar')).toBeVisible()
    await expect(page.getByTestId('main-content')).toBeVisible()

    // 空状态
    await expect(page.getByTestId('empty-state')).toBeVisible()
    await expect(page.getByTestId('empty-state-element')).toBeVisible()
    await expect(page.getByTestId('empty-icon')).toBeVisible()
    await expect(page.getByTestId('clear-content-button')).toBeDisabled()

    // Widget 列表（4种类型）
    await expect(page.getByTestId('widget-item-chart')).toBeVisible()
    await expect(page.getByTestId('widget-item-table')).toBeVisible()
    await expect(page.getByTestId('widget-item-calculator')).toBeVisible()
    await expect(page.getByTestId('widget-item-progress')).toBeVisible()

    // 生成按钮
    await expect(page.getByTestId('generate-widget-chart')).toBeVisible()
    await expect(page.getByTestId('generate-widget-table')).toBeVisible()
    await expect(page.getByTestId('generate-widget-calculator')).toBeVisible()
    await expect(page.getByTestId('generate-widget-progress')).toBeVisible()

    // 系统说明
    await expect(page.getByTestId('info-card')).toBeVisible()

    await page.waitForTimeout(WAIT_TIME)
  })
})
