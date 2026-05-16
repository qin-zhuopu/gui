/**
 * Markdown → SSE Token 流 单元测试
 *
 * 测试对象：server/src/sse/markdown-stream.ts
 * 策略：mock Response 对象，收集 write 调用，验证 token 切分逻辑
 */

import { streamMarkdown, streamMarkdownChunks, createMarkdownWriter } from '../src/sse/markdown-stream'

/** 创建 mock Response，收集所有 write 输出 */
function createMockRes() {
  const chunks: string[] = []
  const res = {
    setHeader: jest.fn(),
    flushHeaders: jest.fn(),
    write: jest.fn((data: string) => { chunks.push(data) }),
    end: jest.fn(),
  }
  return { res: res as any, chunks }
}

/** 从 chunks 中提取所有 token（解析 data: "xxx" 格式） */
function extractTokens(chunks: string[]): string[] {
  const tokens: string[] = []
  for (const chunk of chunks) {
    if (chunk.startsWith('data: ') && !chunk.includes('[DONE]')) {
      const raw = chunk.slice(6).replace(/\n\n$/, '')
      try {
        tokens.push(JSON.parse(raw))
      } catch {
        tokens.push(raw)
      }
    }
  }
  return tokens
}

/** 拼接所有 token 还原原始 Markdown */
function joinTokens(chunks: string[]): string {
  return extractTokens(chunks).join('')
}

// 用 0 延迟加速测试
const FAST_CONFIG = { config: { charDelay: 0, widgetDelay: 0, stepMultiplier: 0 } }

describe('Markdown → SSE Token 流', () => {

  describe('SSE 协议', () => {
    it('设置正确的 SSE 响应头', async () => {
      const { res } = createMockRes()
      await streamMarkdown(res, '你好', FAST_CONFIG)

      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/event-stream')
      expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-cache')
      expect(res.setHeader).toHaveBeenCalledWith('Connection', 'keep-alive')
      expect(res.setHeader).toHaveBeenCalledWith('X-Accel-Buffering', 'no')
      expect(res.flushHeaders).toHaveBeenCalled()
    })

    it('流结束时发送 [DONE] 并调用 end()', async () => {
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, '测试', FAST_CONFIG)

      expect(chunks[chunks.length - 1]).toBe('data: [DONE]\n\n')
      expect(res.end).toHaveBeenCalled()
    })

    it('每个 token 都是 data: JSON\\n\\n 格式', async () => {
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, 'hello', FAST_CONFIG)

      // 除了 [DONE]，每个 chunk 都符合 SSE 格式
      const dataChunks = chunks.filter(c => !c.includes('[DONE]'))
      for (const chunk of dataChunks) {
        expect(chunk).toMatch(/^data: .+\n\n$/)
      }
    })
  })

  describe('普通文本切分', () => {
    it('中文按单字切分', async () => {
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, '你好世界', FAST_CONFIG)

      const tokens = extractTokens(chunks)
      expect(tokens).toEqual(['你', '好', '世', '界'])
    })

    it('英文按单词切分', async () => {
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, 'hello world', FAST_CONFIG)

      const tokens = extractTokens(chunks)
      expect(tokens).toEqual(['hello', ' ', 'world'])
    })

    it('中英混合正确切分', async () => {
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, '你好world', FAST_CONFIG)

      const tokens = extractTokens(chunks)
      expect(tokens).toEqual(['你', '好', 'world'])
    })

    it('换行符作为独立 token', async () => {
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, '第一行\n第二行', FAST_CONFIG)

      const tokens = extractTokens(chunks)
      expect(tokens).toContain('\n')
      // "第一行" = 3 个中文字 token，然后 \n
      expect(tokens.indexOf('\n')).toBe(3)
    })

    it('markdown 标记（**）作为独立 token', async () => {
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, '**粗体**', FAST_CONFIG)

      const tokens = extractTokens(chunks)
      expect(tokens[0]).toBe('**')
      expect(tokens[tokens.length - 1]).toBe('**')
    })

    it('拼接所有 token 还原原始文本', async () => {
      const original = '你好 **world**\n第二行 test123'
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, original, FAST_CONFIG)

      expect(joinTokens(chunks)).toBe(original)
    })
  })

  describe('show-widget 围栏切分', () => {
    const widgetMd = '```show-widget\n{"title":"测试","widget_code":"<div>hello</div>"}\n```'

    it('围栏开头作为独立 token', async () => {
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, widgetMd, FAST_CONFIG)

      const tokens = extractTokens(chunks)
      expect(tokens[0]).toBe('```show-widget\n')
    })

    it('围栏结尾作为独立 token', async () => {
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, widgetMd, FAST_CONFIG)

      const tokens = extractTokens(chunks)
      expect(tokens[tokens.length - 1]).toBe('\n```')
    })

    it('JSON 内容按块切分（≤100 字符）', async () => {
      const longJson = JSON.stringify({ title: '测试', widget_code: '<div>' + 'x'.repeat(200) + '</div>' })
      const longWidget = '```show-widget\n' + longJson + '\n```'

      const { res, chunks } = createMockRes()
      await streamMarkdown(res, longWidget, FAST_CONFIG)

      const tokens = extractTokens(chunks)
      // 中间的 JSON 块每个 ≤ 100 字符
      const jsonTokens = tokens.slice(1, -1)
      for (const t of jsonTokens) {
        expect(t.length).toBeLessThanOrEqual(100)
      }
    })

    it('拼接所有 token 还原原始 widget', async () => {
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, widgetMd, FAST_CONFIG)

      expect(joinTokens(chunks)).toBe(widgetMd)
    })
  })

  describe('混合内容（文本 + widget）', () => {
    it('文本在 widget 前后正确切分', async () => {
      const md = '开始\n```show-widget\n{"title":"t","widget_code":"<b>hi</b>"}\n```\n结束'
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, md, FAST_CONFIG)

      const joined = joinTokens(chunks)
      expect(joined).toBe(md)
    })

    it('多个 widget 块各自独立切分', async () => {
      const w1 = '```show-widget\n{"title":"w1","widget_code":"<p>1</p>"}\n```'
      const w2 = '```show-widget\n{"title":"w2","widget_code":"<p>2</p>"}\n```'
      const md = `文本1\n${w1}\n中间\n${w2}\n文本2`

      const { res, chunks } = createMockRes()
      await streamMarkdown(res, md, FAST_CONFIG)

      const joined = joinTokens(chunks)
      expect(joined).toBe(md)

      // 应该有两个围栏开头
      const tokens = extractTokens(chunks)
      const fenceStarts = tokens.filter(t => t === '```show-widget\n')
      expect(fenceStarts).toHaveLength(2)
    })
  })

  describe('streamMarkdownChunks', () => {
    it('多段 Markdown 依次输出', async () => {
      const { res, chunks } = createMockRes()
      await streamMarkdownChunks(res, ['你好', '世界'], FAST_CONFIG)

      const tokens = extractTokens(chunks)
      expect(tokens).toEqual(['你', '好', '世', '界'])
    })

    it('只发送一次 [DONE]', async () => {
      const { res, chunks } = createMockRes()
      await streamMarkdownChunks(res, ['a', 'b', 'c'], FAST_CONFIG)

      const doneCount = chunks.filter(c => c.includes('[DONE]')).length
      expect(doneCount).toBe(1)
    })
  })

  describe('createMarkdownWriter', () => {
    it('write 多次后 done 结束', async () => {
      const { res, chunks } = createMockRes()
      const writer = createMarkdownWriter(res, FAST_CONFIG)

      await writer.write('第一段')
      await writer.write('第二段')
      writer.done()

      const joined = joinTokens(chunks)
      expect(joined).toBe('第一段第二段')
      expect(chunks[chunks.length - 1]).toBe('data: [DONE]\n\n')
      expect(res.end).toHaveBeenCalled()
    })
  })

  describe('幂等性 — 输入输出一致', () => {
    const cases = [
      '纯中文文本',
      'pure english text',
      '**bold** and *italic*',
      '# 标题\n\n正文内容\n\n- 列表项1\n- 列表项2',
      '| 表头1 | 表头2 |\n|------|------|\n| 数据1 | 数据2 |',
      '```show-widget\n{"title":"","widget_code":"<button>click</button>"}\n```',
      '混合\n```show-widget\n{"title":"t","widget_code":"<div>w</div>"}\n```\n尾部',
    ]

    test.each(cases)('还原: %s', async (md) => {
      const { res, chunks } = createMockRes()
      await streamMarkdown(res, md, FAST_CONFIG)
      expect(joinTokens(chunks)).toBe(md)
    })
  })
})
