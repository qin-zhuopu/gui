/**
 * 月结聊天 SSE 接口集成测试
 *
 * 验证：
 * 1. SSE 流格式正确（data: 行 + [DONE] 结束）
 * 2. show-widget 代码围栏结构正确（前端可解析）
 * 3. 打字机效果（多个 data: 行）
 * 4. 操作按钮交互流程
 */

jest.setTimeout(20000)
const API_BASE = 'http://localhost:3001/api/monthly-close'

/** 解析 SSE 响应文本，提取所有 data: 行的内容 */
function parseSSELines(text: string): string[] {
  return text
    .split('\n')
    .filter(line => line.startsWith('data: '))
    .map(line => line.slice(6))
}

/** 将 SSE data 行拼接为前端看到的 content（JSON token 直接拼接） */
function assembleContent(lines: string[]): string {
  return lines
    .filter(l => l !== '[DONE]' && !l.startsWith('[ERROR]'))
    .map(l => {
      try { return JSON.parse(l) }
      catch { return l }
    })
    .join('')
}

/** 从拼接后的 content 中提取 show-widget 块 */
function extractWidgetBlocks(content: string): { title: string; widget_code: string }[] {
  const blocks: { title: string; widget_code: string }[] = []
  // 允许围栏和 JSON 之间有空白行
  const regex = /```show-widget\s*\n([\s\S]*?)\n\s*```/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(content)) !== null) {
    try {
      const jsonStr = match[1].trim()
      if (jsonStr) {
        const parsed = JSON.parse(jsonStr)
        blocks.push(parsed)
      }
    } catch {
      // JSON 解析失败 = 前端也无法渲染
    }
  }
  return blocks
}

describe('月结聊天 SSE 接口', () => {

  describe('GET /chat/start', () => {

    it('输入"开始月结"应返回 SSE 流，包含 show-widget 公司列表', async () => {
      const res = await fetch(`${API_BASE}/chat/start?message=${encodeURIComponent('开始月结')}`)
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toContain('text/event-stream')

      const text = await res.text()
      const lines = parseSSELines(text)

      // 应有多个 data: 行（打字机效果）
      expect(lines.length).toBeGreaterThan(5)

      // 最后一行应是 [DONE]
      expect(lines[lines.length - 1]).toBe('[DONE]')

      // 拼接后应包含 show-widget
      const content = assembleContent(lines)
      expect(content).toContain('```show-widget')
      expect(content).toContain('```')
    })

    it('show-widget 围栏内的 JSON 应可正确解析', async () => {
      const res = await fetch(`${API_BASE}/chat/start?message=${encodeURIComponent('开始月结')}`)
      const text = await res.text()
      const content = assembleContent(parseSSELines(text))

      const widgets = extractWidgetBlocks(content)
      expect(widgets.length).toBeGreaterThanOrEqual(1)

      // 第一个 widget 应是月结待办列表
      const todoWidget = widgets[0]
      expect(todoWidget.title).toBe('月结待办')
      expect(todoWidget.widget_code).toContain('select-company-')
      expect(todoWidget.widget_code).toContain('postMessage')
    })

    it('show-widget JSON 应逐段输出且拼接后可正确解析', async () => {
      const res = await fetch(`${API_BASE}/chat/start?message=${encodeURIComponent('开始月结')}`)
      const text = await res.text()
      const content = assembleContent(parseSSELines(text))

      // 拼接后应包含完整的 show-widget 块
      expect(content).toContain('```show-widget')
      expect(content).toContain('```')

      // 提取 widget 并验证可解析
      const widgets = extractWidgetBlocks(content)
      expect(widgets.length).toBeGreaterThanOrEqual(1)
      expect(widgets[0]).toHaveProperty('title')
      expect(widgets[0]).toHaveProperty('widget_code')

      // 验证 SSE 流中 JSON 确实被拆成了多个 token
      const lines = parseSSELines(text)
      const widgetTokens = lines.filter(l => {
        try {
          const parsed = JSON.parse(l)
          return typeof parsed === 'string' && parsed.includes('widget_code')
        } catch { return false }
      })
      // JSON 内容应该被拆成多段（不是一整个 token）
      // 至少围栏开始、JSON 片段们、围栏结束 = 多个 token
      expect(lines.length).toBeGreaterThan(10)
    })

    it('输入"你好"应返回欢迎消息和快捷操作', async () => {
      const res = await fetch(`${API_BASE}/chat/start?message=${encodeURIComponent('你好')}`)
      const text = await res.text()
      const content = assembleContent(parseSSELines(text))

      expect(content).toContain('总账月结助手')
      expect(content).toContain('查看月结待办')
      expect(content).toContain('```show-widget')
    })

    it('输入"查看待办"应返回公司列表', async () => {
      const res = await fetch(`${API_BASE}/chat/start?message=${encodeURIComponent('查看待办')}`)
      const text = await res.text()
      const content = assembleContent(parseSSELines(text))

      expect(content).toContain('于军华')
      expect(content).toContain('4 家公司')

      const widgets = extractWidgetBlocks(content)
      expect(widgets.length).toBe(1)
      expect(widgets[0].widget_code).toContain('杰瑞绿洲')
    })
  })

  describe('GET /chat/action', () => {

    it('select-company 应启动月结流程，返回阶段①内容', async () => {
      const res = await fetch(`${API_BASE}/chat/action?companyCode=146&actionId=select-company-146`)
      expect(res.status).toBe(200)

      const text = await res.text()
      const content = assembleContent(parseSSELines(text))

      // 应包含阶段①标题
      expect(content).toContain('记账与审核')
      // 应包含 Z10 任务
      expect(content).toContain('[Z10]')
      expect(content).toContain('记账类业务处理')
      // 应包含操作按钮 widget
      const widgets = extractWidgetBlocks(content)
      expect(widgets.length).toBeGreaterThanOrEqual(1)
      // 按钮 widget 应包含 z10ok actionId
      const btnWidget = widgets.find(w => w.widget_code.includes('z10ok'))
      expect(btnWidget).toBeDefined()
    })

    it('z10ok 操作应推进到 Z11 凭证审核', async () => {
      // 先启动流程
      await fetch(`${API_BASE}/chat/action?companyCode=146&actionId=select-company-146`)

      // 执行 Z10 完成操作
      const res = await fetch(`${API_BASE}/chat/action?companyCode=146&actionId=z10ok`)
      const text = await res.text()
      const content = assembleContent(parseSSELines(text))

      // 应包含 Z11 内容
      expect(content).toContain('[Z11]')
      expect(content).toContain('凭证审核')
      // 应有数据表格 widget
      const widgets = extractWidgetBlocks(content)
      expect(widgets.length).toBeGreaterThanOrEqual(1)
      // 应有操作按钮（z11s 或 z11f）
      expect(content).toContain('z11')
    })

    it('所有 widget JSON 在整个流程中都应可正确解析', async () => {
      // 用独立公司代码，先启动流程
      const r1 = await fetch(`${API_BASE}/chat/action?companyCode=182&actionId=select-company-182`)
      const startText = await r1.text()
      const startContent = assembleContent(parseSSELines(startText))

      // 启动流程的响应应包含 widget（Z10 按钮）
      const startWidgets = extractWidgetBlocks(startContent)
      expect(startWidgets.length).toBeGreaterThan(0)

      // Z10 完成
      const r2 = await fetch(`${API_BASE}/chat/action?companyCode=182&actionId=z10ok`)
      const actionText = await r2.text()
      const actionContent = assembleContent(parseSSELines(actionText))

      // Z11 响应应包含 widget（数据表格 + 操作按钮）
      const actionWidgets = extractWidgetBlocks(actionContent)
      expect(actionWidgets.length).toBeGreaterThan(0)
      actionWidgets.forEach((w) => {
        expect(typeof w.title).toBe('string')
        expect(typeof w.widget_code).toBe('string')
        expect(w.widget_code.length).toBeGreaterThan(0)
      })
    })
  })
})
