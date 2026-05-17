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

    // 备注输入框必须存在
    const remarkInput = lastFrame!.locator('input[id^="remark-"]')
    await expect(remarkInput.first()).toBeVisible()
    const placeholder = await remarkInput.first().getAttribute('placeholder')
    expect(placeholder).toContain('备注')

    // 操作按钮必须在卡片内（不是外层）
    const buttons = lastFrame!.locator('button')
    const btnCount = await buttons.count()
    expect(btnCount).toBeGreaterThan(0)

    // 按钮文案
    const allText = await buttons.allTextContents()
    expect(allText.some(t => t.includes('确认完成') || t.includes('跳过'))).toBe(true)

    // 卡片和按钮之间不应有大空白（卡片高度合理）
    const cardRoot = lastFrame!.locator('#__root > div')
    const box = await cardRoot.first().boundingBox()
    expect(box).toBeTruthy()
    // 卡片内容紧凑：数据区+备注+按钮应该在 400px 以内
    expect(box!.height).toBeLessThan(400)
  })

  test('决策卡片 iframe 无滚动条（高度自适应）', async ({ page }) => {
    await page.getByTestId('dag-suggestion-init').click()
    await page.waitForTimeout(2000)

    const input = page.getByTestId('dag-input')
    await input.fill('C001')
    await page.getByTestId('dag-send-btn').click()
    await page.waitForTimeout(5000)

    // 检查 widget-renderer 容器高度 >= iframe 内容高度
    const renderers = page.locator('[data-testid^="widget-renderer-"]')
    const count = await renderers.count()
    expect(count).toBeGreaterThan(0)

    for (let i = 0; i < count; i++) {
      const renderer = renderers.nth(i)
      const rendererBox = await renderer.boundingBox()
      if (!rendererBox) continue

      const iframe = renderer.locator('iframe')
      const iframeBox = await iframe.boundingBox()
      if (!iframeBox) continue

      // 容器和 iframe 高度应该一致
      expect(rendererBox.height).toBe(iframeBox.height)
      // 高度不应该是初始值 100（说明 resize 生效了）
      expect(iframeBox.height).toBeGreaterThan(100)
    }

    // ─── 聊天窗口自动滚动到底部 ───
    const scrollEl = page.getByTestId('dag-messages')
    const isAtBottom = await scrollEl.evaluate((el: HTMLElement) => {
      return el.scrollTop + el.clientHeight >= el.scrollHeight - 10
    })
    expect(isAtBottom).toBe(true)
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

    // ─── 用 data-testid 逐个断言可见性 ───
    // 卡片根容器
    await expect(lastFrame!.locator('[data-testid="card-Z10"]')).toBeVisible()
    // Header
    await expect(lastFrame!.locator('[data-testid="card-header-Z10"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-badge-Z10"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-name-Z10"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-status-Z10"]')).toBeVisible()
    // Body
    await expect(lastFrame!.locator('[data-testid="card-body-Z10"]')).toBeVisible()
    // Footer
    await expect(lastFrame!.locator('[data-testid="card-footer-Z10"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-remark-Z10"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-actions-Z10"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-btn-approve-Z10"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-btn-skip-Z10"]')).toBeVisible()

    // ─── 数据内容断言 ───
    const html = await lastFrame!.locator('[data-testid="card-body-Z10"]').innerHTML()
    expect(html).toContain('156')
    expect(html).toContain('12,450,000')
    expect(html).toContain('检查要点')

    // ─── 可交互断言 ───
    await expect(lastFrame!.locator('[data-testid="card-remark-Z10"]')).toBeEditable()
    await expect(lastFrame!.locator('[data-testid="card-btn-approve-Z10"]')).toBeEnabled()
    await expect(lastFrame!.locator('[data-testid="card-btn-skip-Z10"]')).toBeEnabled()
  })
})

test.describe('生成式 UI — Z11 异常卡片 DOM 完整性', () => {

  test.beforeEach(async ({ page }) => {
    await fetch('http://localhost:3001/api/mc/reset', { method: 'POST' })
    await page.goto(DAG_URL)
    await page.waitForLoadState('domcontentloaded')

    // 初始化 + 启动 + 确认 Z10 → 触发 Z11
    await page.getByTestId('dag-suggestion-init').click()
    await page.waitForTimeout(2000)
    const input = page.getByTestId('dag-input')
    await input.fill('C001')
    await page.getByTestId('dag-send-btn').click()
    await page.waitForTimeout(4000)
    // 确认 Z10（通过 iframe 内按钮）
    const iframes = page.getByTestId('widget-iframe')
    const z10Frame = await iframes.last().contentFrame()
    await z10Frame!.locator('[data-testid="card-btn-approve-Z10"]').click()
    await page.waitForTimeout(3000)
  })

  test('Z11 异常卡片所有 DOM 元素可见、可交互、无滚动条', async ({ page }) => {
    const iframes = page.getByTestId('widget-iframe')
    const lastFrame = await iframes.last().contentFrame()
    expect(lastFrame).toBeTruthy()

    // ─── 用 data-testid 逐个断言可见性 ───
    await expect(lastFrame!.locator('[data-testid="card-Z11"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-header-Z11"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-badge-Z11"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-name-Z11"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-status-Z11"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-body-Z11"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-footer-Z11"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-remark-Z11"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-actions-Z11"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-btn-approve-Z11"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-btn-retry-Z11"]')).toBeVisible()
    await expect(lastFrame!.locator('[data-testid="card-btn-skip-Z11"]')).toBeVisible()

    // ─── 数据内容断言 ───
    const bodyHtml = await lastFrame!.locator('[data-testid="card-body-Z11"]').innerHTML()
    expect(bodyHtml).toContain('#1042')
    expect(bodyHtml).toContain('#1078')
    expect(bodyHtml).toContain('#1103')
    expect(bodyHtml).toContain('借贷不平')
    expect(bodyHtml).toContain('缺少附件')
    expect(bodyHtml).toContain('科目使用错误')

    // 状态标签文案
    const statusText = await lastFrame!.locator('[data-testid="card-status-Z11"]').textContent()
    expect(statusText).toBe('异常')

    // ─── 可交互断言 ───
    await expect(lastFrame!.locator('[data-testid="card-remark-Z11"]')).toBeEditable()
    await expect(lastFrame!.locator('[data-testid="card-btn-approve-Z11"]')).toBeEnabled()
    await expect(lastFrame!.locator('[data-testid="card-btn-retry-Z11"]')).toBeEnabled()
    await expect(lastFrame!.locator('[data-testid="card-btn-skip-Z11"]')).toBeEnabled()

    // ─── 无滚动条断言（卡片无 overflow:hidden，高度自适应） ───
    const cardStyle = await lastFrame!.locator('[data-testid="card-Z11"]').getAttribute('style')
    expect(cardStyle).not.toContain('overflow')
  })
})
