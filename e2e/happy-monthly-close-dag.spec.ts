/**
 * [Happy Path] 月结 DAG 版 — 完整业务流程演示
 *
 * 命名规范：happy-{业务模块}.spec.ts
 * 用途：验证 + 功能演示，跑完整个预期的 happy path
 *
 * 场景：C001 杰瑞集团总部完整月结流程
 *   初始化 → 启动 C001 → Z10 确认 → Z11 跳过 → Z12 确认
 *   → Z13 确认 → (Z14/Z15 自动) → Z16 确认
 *   → (阶段② 自动节点全部通过) → 流程完成
 *
 * 前置条件（由 global-setup.ts 自动检查）：
 *   Chrome CDP:9223 / 前端:5173 / 后端:3001
 */

import { test, expect } from './setup'

const DAG_URL = 'http://localhost:5173/monthly-close-chat'

test.describe('[Happy Path] 月结 DAG — C001 完整流程', () => {

  test('C001 从初始化到流程完成', async ({ page }) => {
    // ═══ 第一步：打开页面 ═══
    await page.goto(DAG_URL)
    await page.waitForLoadState('domcontentloaded')

    // 重置后端状态确保干净起点
    await fetch('http://localhost:3001/api/mc/reset', { method: 'POST' })

    await expect(page.getByTestId('mc-dag-page')).toBeVisible()
    await expect(page.getByTestId('dag-welcome')).toBeVisible()

    // ═══ 第二步：初始化月结任务 ═══
    await page.getByTestId('dag-suggestion-init').click()
    await page.waitForTimeout(2000)

    const messages = page.getByTestId('dag-messages')
    await expect(messages).toContainText('月结任务已初始化')

    // 公司列表在 show-widget iframe 中渲染
    const widgetIframe = page.getByTestId('widget-iframe')
    await expect(widgetIframe.first()).toBeVisible({ timeout: 5000 })
    const frame = await widgetIframe.first().contentFrame()
    expect(frame).toBeTruthy()
    const iframeContent = await frame!.locator('#__root').innerHTML()
    expect(iframeContent).toContain('C001')
    expect(iframeContent).toContain('杰瑞集团总部')

    // ═══ 第三步：启动 C001 月结 ═══
    const input = page.getByTestId('dag-input')
    await input.fill('C001')
    await page.getByTestId('dag-send-btn').click()
    await page.waitForTimeout(3000)

    await expect(messages).toContainText('正在启动')
    await expect(messages).toContainText('杰瑞集团总部')

    // ═══ 第四步：Z10 记账凭证录入 — 确认完成 ═══
    await expect(messages).toContainText('[Z10] 记账凭证录入')
    const z10Approve = page.getByTestId('action-approve:C001:Z10')
    await expect(z10Approve).toBeVisible()
    await z10Approve.click()
    await page.waitForTimeout(2000)

    // ═══ 第五步：Z11 凭证审核 — 异常，选择跳过 ═══
    await expect(messages).toContainText('[Z11] 凭证审核')
    await expect(messages).toContainText('借贷')
    const z11Skip = page.getByTestId('action-skip:C001:Z11')
    await expect(z11Skip).toBeVisible()
    await z11Skip.click()
    await page.waitForTimeout(2000)

    // ═══ 第六步：Z12 费用计提 — 确认完成 ═══
    await expect(messages).toContainText('[Z12] 费用计提')
    const z12Approve = page.getByTestId('action-approve:C001:Z12')
    await expect(z12Approve).toBeVisible()
    await z12Approve.click()
    await page.waitForTimeout(2000)

    // ═══ 第七步：Z13 折旧摊销 — 确认完成 ═══
    await expect(messages).toContainText('[Z13] 折旧摊销')
    const z13Approve = page.getByTestId('action-approve:C001:Z13')
    await expect(z13Approve).toBeVisible()
    await z13Approve.click()
    await page.waitForTimeout(2000)

    // Z14 + Z15 自动完成，应该有系统消息
    await expect(messages).toContainText('自动结转损益')
    await expect(messages).toContainText('自动汇兑损益')

    // ═══ 第八步：Z16 期末调整 — 确认完成 ═══
    await expect(messages).toContainText('[Z16] 期末调整')
    const z16Approve = page.getByTestId('action-approve:C001:Z16')
    await expect(z16Approve).toBeVisible()
    await z16Approve.click()
    await page.waitForTimeout(4000)

    // Z16 完成后，阶段② 的 auto 和 check-retry 节点全部自动通过
    // （mock executor 中除 Z11 外的 check-retry 都 auto_complete）
    // 最终应该收到流程完成通知

    // ═══ 第九步：验证流程完成 ═══
    await expect(messages).toContainText('月结流程已全部完成', { timeout: 10000 })
    await expect(messages).toContainText('16 个节点')
    await expect(messages).toContainText('1 个跳过') // Z11 被跳过
  })
})
