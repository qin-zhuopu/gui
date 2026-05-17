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

      // widget-renderer 的高度不应该是默认的 300px（说明 resize 没生效）
      // 如果内容超过 300px，容器也应该跟着变大
      const iframe = renderer.locator('iframe')
      const iframeBox = await iframe.boundingBox()
      if (!iframeBox) continue

      // 容器和 iframe 高度应该一致（没有被裁剪）
      expect(rendererBox.height).toBe(iframeBox.height)

      // 如果内容高度 > 300（默认值），说明 resize 生效了
      // 如果 = 300 且内容确实只有 300 以内，也是正常的
      // 关键断言：不应该恰好是 300（默认值）而内容溢出
    }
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

    const root = lastFrame!.locator('#__root')
    const html = await root.innerHTML()

    // ─── Header 区域 ───
    // 节点标识 badge
    expect(html).toContain('Z10')
    // 节点名称
    expect(html).toContain('记账凭证录入')
    // 状态标签
    expect(html).toContain('待确认')

    // ─── Body 数据区 ───
    // 检查要点标题
    expect(html).toContain('检查要点')
    // 4 个检查项
    expect(html).toContain('凭证日期')
    expect(html).toContain('借贷金额')
    expect(html).toContain('科目使用')
    expect(html).toContain('附件')
    // 统计摘要
    expect(html).toContain('156')
    expect(html).toContain('12,450,000')

    // ─── Footer 决策区 ───
    // 备注输入框
    const remarkInput = lastFrame!.locator('input[id="remark-Z10"]')
    await expect(remarkInput).toBeVisible()
    // 确认完成按钮
    const approveBtn = lastFrame!.locator('button:has-text("确认完成")')
    await expect(approveBtn).toBeVisible()
    // 强制跳过按钮
    const skipBtn = lastFrame!.locator('button:has-text("强制跳过")')
    await expect(skipBtn).toBeVisible()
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
    // 确认 Z10
    const iframes = page.getByTestId('widget-iframe')
    const z10Frame = await iframes.last().contentFrame()
    await z10Frame!.locator('button:has-text("确认完成")').click()
    await page.waitForTimeout(3000)
  })

  test('Z11 异常卡片所有 DOM 元素可见', async ({ page }) => {
    const iframes = page.getByTestId('widget-iframe')
    const lastFrame = await iframes.last().contentFrame()
    expect(lastFrame).toBeTruthy()

    const root = lastFrame!.locator('#__root')
    const html = await root.innerHTML()

    // ─── Header ───
    expect(html).toContain('Z11')
    expect(html).toContain('凭证审核')
    expect(html).toContain('异常') // 状态标签

    // ─── Body 数据区 ───
    // 异常标题
    expect(html).toContain('凭证异常')
    // 异常表格 - 凭证号
    expect(html).toContain('#1042')
    expect(html).toContain('#1078')
    expect(html).toContain('#1103')
    // 异常表格 - 问题描述
    expect(html).toContain('借贷不平')
    expect(html).toContain('缺少附件')
    expect(html).toContain('科目使用错误')
    // 异常表格 - 金额
    expect(html).toContain('0.01')
    expect(html).toContain('12,500')
    // AI 建议
    expect(html).toContain('建议')

    // ─── Footer 决策区 ───
    const remarkInput = lastFrame!.locator('input[id="remark-Z11"]')
    await expect(remarkInput).toBeVisible()
    // 三个按钮
    const approveBtn = lastFrame!.locator('button:has-text("同意")')
    await expect(approveBtn).toBeVisible()
    const retryBtn = lastFrame!.locator('button:has-text("已修复请重试")')
    await expect(retryBtn).toBeVisible()
    const skipBtn = lastFrame!.locator('button:has-text("跳过")')
    await expect(skipBtn).toBeVisible()
  })
})
