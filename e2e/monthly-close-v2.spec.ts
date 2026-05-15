import { test, expect, MONTHLY_CLOSE_URL } from './setup'

test.describe('月结生成式 UI — 最小 Happy Path', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(MONTHLY_CLOSE_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('页面加载 → 显示待办列表 → 点击开始 → 进入双栏 → 出现欢迎消息', async ({ page }) => {
    // 1. 页面加载 — 基本结构
    await expect(page.getByTestId('monthly-close-page')).toBeVisible()
    await expect(page.getByTestId('mc-header')).toBeVisible()

    // 2. 待办列表可见
    await expect(page.getByTestId('todo-list')).toBeVisible()

    // 3. 至少有一个公司待办卡片
    const firstTodo = page.getByTestId(/todo-item-.+/).first()
    await expect(firstTodo).toBeVisible()

    // 4. 点击第一个公司的"开始月结"
    const startBtn = page.getByTestId(/start-btn-.+/).first()
    await expect(startBtn).toBeVisible()
    await startBtn.click()

    // 5. 等待双栏布局出现
    await expect(page.getByTestId('mc-main')).toBeVisible({ timeout: 5000 })
    await expect(page.getByTestId('mc-left')).toBeVisible()
    await expect(page.getByTestId('mc-right')).toBeVisible()

    // 6. 聊天面板可见
    await expect(page.getByTestId('chat-panel')).toBeVisible()

    // 7. 出现阶段①分隔
    await expect(page.getByTestId('stage-1')).toBeVisible({ timeout: 5000 })

    // 8. 数据面板可见（tab 栏和内容区）
    await expect(page.getByTestId('data-panel')).toBeVisible()
    await expect(page.getByTestId('tab-bar')).toBeVisible()
  })
})
