import { test, expect, WAIT_TIME, DEMO_URL } from './setup'

test.describe('未闭合 Widget 渲染测试', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(DEMO_URL)
    await page.waitForLoadState('domcontentloaded')
  })

  test('应该渲染未闭合的 widget_code 内容', async ({ page }) => {
    const generateButton = page.getByTestId('generate-widget-chart')
    await generateButton.click()

    // 等待 iframe 出现
    await page.waitForTimeout(300)

    const iframe = page.getByTestId('widget-iframe')
    await expect(iframe.first()).toBeVisible()

    const frame = await iframe.first().contentFrame()

    if (frame) {
      // 检查早期的内容 - 此时 widget_code 应该只有部分
      const earlyContent = await frame.locator('#__root').innerHTML() || ''
      const earlyLength = earlyContent.length

      console.log('=== 300ms 时的内容 ===')
      console.log(`长度: ${earlyLength}`)
      console.log(`内容: ${earlyContent.slice(0, 150).replace(/\n/g, '\\n')}`)

      // 即使 widget_code 未闭合，也应该有部分内容被渲染
      // 可能是加载提示，也可能是部分 HTML
      expect(earlyLength).toBeGreaterThan(0)

      // 等待更长时间，内容应该增长
      await page.waitForTimeout(1000)
      const laterContent = await frame.locator('#__root').innerHTML() || ''
      const laterLength = laterContent.length

      console.log('=== 1300ms 时的内容 ===')
      console.log(`长度: ${laterLength}`)
      console.log(`内容: ${laterContent.slice(0, 150).replace(/\n/g, '\\n')}`)

      // 内容长度应该增加
      expect(laterLength).toBeGreaterThan(earlyLength)

      // 如果有实际 HTML 内容（不是加载提示），验证它包含部分 HTML 结构
      if (laterContent.includes('<div') || laterContent.includes('<canvas')) {
        console.log('✓ 检测到部分 HTML 内容被渲染')
        expect(laterContent).toBeTruthy()
      }
    }

    // 等待生成完成
    await page.waitForTimeout(10000)
    await page.waitForTimeout(WAIT_TIME)
  })

  test('未闭合时显示的 HTML 应该是有效的片段', async ({ page }) => {
    const generateButton = page.getByTestId('generate-widget-chart')
    await generateButton.click()

    await page.waitForTimeout(500)

    const iframe = page.getByTestId('widget-iframe')
    const frame = await iframe.first().contentFrame()

    if (frame) {
      const content = await frame.locator('#__root').innerHTML() || ''

      console.log('=== 500ms 时的 HTML 片段 ===')
      console.log(content.slice(0, 200))

      // 检查是否有加载提示或部分 HTML
      const hasLoadingText = content.includes('正在生成组件')
      const hasPartialHtml = content.includes('<div') || content.includes('<canvas')

      console.log(`有加载提示: ${hasLoadingText}`)
      console.log(`有部分 HTML: ${hasPartialHtml}`)

      // 至少应该有其中一个
      expect(hasLoadingText || hasPartialHtml).toBe(true)
    }

    await page.waitForTimeout(10000)
    await page.waitForTimeout(WAIT_TIME)
  })

  test('流式过程中 iframe 内容应该持续增长', async ({ page }) => {
    const generateButton = page.getByTestId('generate-widget-chart')
    await generateButton.click()

    await page.waitForTimeout(200)

    const iframe = page.getByTestId('widget-iframe')
    const frame = await iframe.first().contentFrame()

    if (frame) {
      const lengths: number[] = []

      // 每 500ms 采样一次，共 6 次
      for (let i = 0; i < 6; i++) {
        const content = await frame.locator('#__root').innerHTML() || ''
        const length = content.length
        lengths.push(length)

        console.log(`时间: ${200 + i * 500}ms, 内容长度: ${length}`)
        if (length > 0) {
          console.log(`  预览: ${content.slice(0, 60).replace(/\n/g, '\\n')}...`)
        }

        await page.waitForTimeout(500)
      }

      // 验证：至少有一次内容增长
      let hasGrowth = false
      for (let i = 1; i < lengths.length; i++) {
        if (lengths[i] > lengths[i - 1]) {
          hasGrowth = true
          console.log(`✓ 内容在 ${200 + (i - 1) * 500}ms -> ${200 + i * 500}ms 期间增长了 ${lengths[i] - lengths[i - 1]} 字符`)
        }
      }

      expect(hasGrowth).toBe(true)
    }

    await page.waitForTimeout(9000)
    await page.waitForTimeout(WAIT_TIME)
  })

  test('最终渲染应该是完整的 widget', async ({ page }) => {
    const generateButton = page.getByTestId('generate-widget-chart')
    await generateButton.click()

    // 等待生成完成
    await page.waitForTimeout(9000)

    const iframe = page.getByTestId('widget-iframe').first()
    await expect(iframe).toBeVisible()

    const frame = await iframe.contentFrame()

    if (frame) {
      // 最终应该有完整的 widget-content
      const widgetContent = frame.getByTestId('widget-content')
      await expect(widgetContent).toBeVisible()

      // 应该包含 canvas 元素
      const canvas = frame.locator('#salesChart')
      await expect(canvas).toBeVisible()

      console.log('✓ 最终渲染完整，包含 canvas 元素')
    }

    await page.waitForTimeout(WAIT_TIME)
  })
})
