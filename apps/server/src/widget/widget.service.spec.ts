import { WidgetService } from './widget.service'

describe('WidgetService - 集成测试（未闭合内容）', () => {
  let service: WidgetService

  beforeEach(() => {
    service = new WidgetService()
  })

  describe('流式生成 - 语义化分块测试', () => {
    it('应该返回语义化的分块（让前端能逐步渲染）', (done) => {
      const stream$ = service.streamWidget('chart')

      const chunks: string[] = []
      let index = 0

      const subscription = stream$.subscribe({
        next: (data) => {
          chunks.push(data.content)
          index++

          // 在第3块时检查（此时应该只有部分内容）
          if (index === 3) {
            const accumulated = chunks.join('')
            console.log('=== 第3块时的累积内容 ===')
            console.log(JSON.stringify(accumulated))
            console.log('========================')

            // 应该包含 show-widget 标记
            expect(accumulated).toContain('```show-widget')

            // 应该包含 widget_code 的开始部分
            expect(accumulated).toContain('"widget_code":"')

            // 此时 JSON 应该未闭合（没有结束的 "} `\n```"）
            expect(accumulated).not.toContain('"}\n```')
          }
        },
        complete: () => {
          // 全部接收后验证
          const fullContent = chunks.join('')
          console.log('=== 完整内容长度 ===', fullContent.length)
          console.log('=== 完整内容 ===')
          console.log(fullContent)
          console.log('==================')

          // 最终应该是完整的
          expect(fullContent).toContain('```show-widget')
          expect(fullContent).toContain('"widget_code":"')
          expect(fullContent).toContain('"}\n```')

          done()
        }
      })
    })

    it('每次小块应该增加内容（不是重复发送）', (done) => {
      const stream$ = service.streamWidget('chart')

      const chunks: string[] = []
      let lastLength = 0

      const subscription = stream$.subscribe({
        next: (data) => {
          const content = data.content
          chunks.push(content)

          // 验证内容长度在增长
          expect(content.length).toBeGreaterThan(0)

          // 累积内容应该持续增长
          const accumulated = chunks.join('')
          expect(accumulated.length).toBeGreaterThan(lastLength)
          lastLength = accumulated.length
        },
        complete: done
      })
    })

    it('widget_code 应该被分块发送（不是一次性发送）', (done) => {
      const stream$ = service.streamWidget('chart')

      const chunks: string[] = []
      let widgetCodeChunkCount = 0

      const subscription = stream$.subscribe({
        next: (data) => {
          chunks.push(data.content)
          const accumulated = chunks.join('')

          // 检查 widget_code 内容是否在增长
          const match = accumulated.match(/"widget_code":"((?:[^"\\]|\\.)*)/)
          if (match) {
            const codeLength = match[1].replace(/\\n/g, '\n').replace(/\\t/g, '\t').length
            if (codeLength > 20) {
              widgetCodeChunkCount++
            }
          }
        },
        complete: () => {
          // widget_code 应该被分成多个块发送
          expect(widgetCodeChunkCount).toBeGreaterThan(1)
          done()
        }
      })
    })

    it('应该能看到 widget_code 内容逐步增长', (done) => {
      const stream$ = service.streamWidget('chart')

      const chunks: string[] = []
      const codeLengths: number[] = []

      const subscription = stream$.subscribe({
        next: (data) => {
          chunks.push(data.content)
          const accumulated = chunks.join('')

          // 提取当前的 widget_code 长度
          const match = accumulated.match(/"widget_code":"((?:[^"\\]|\\.)*)/)
          if (match) {
            const code = match[1].replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"')
            codeLengths.push(code.length)

            console.log(`块 ${chunks.length}: widget_code 长度 = ${code.length}`)
          }
        },
        complete: () => {
          // 验证代码长度在增长
          console.log('=== widget_code 长度变化 ===', codeLengths)

          // 应该至少有3次不同的长度
          const uniqueLengths = [...new Set(codeLengths)]
          expect(uniqueLengths.length).toBeGreaterThan(2)

          // 最后的长度应该最长
          expect(codeLengths[codeLengths.length - 1]).toBeGreaterThan(codeLengths[0])

          done()
        }
      })
    })
  })

  describe('createChatStreamData - 未闭合内容测试', () => {
    it('chat 流应该包含语义化的分块', () => {
      const chunks = service.createChatStreamData()

      console.log('=== Chat 流块数 ===', chunks.length)

      // 找到 widget 开始的位置
      let widgetStartIndex = -1
      for (let i = 0; i < chunks.length; i++) {
        const parsed = JSON.parse(chunks[i])
        if (parsed.content.includes('```show-widget')) {
          widgetStartIndex = i
          break
        }
      }

      expect(widgetStartIndex).toBeGreaterThan(-1)

      // 检查 widget 开始后的几块
      const accumulatedAfterWidget = ['']
      for (let i = widgetStartIndex; i < Math.min(widgetStartIndex + 5, chunks.length); i++) {
        const parsed = JSON.parse(chunks[i])
        accumulatedAfterWidget[0] += parsed.content
      }

      console.log('=== Widget 开始后前5块累积 ===')
      console.log(JSON.stringify(accumulatedAfterWidget[0]))

      // 应该有 widget_code 的开始但未结束
      expect(accumulatedAfterWidget[0]).toContain('"widget_code":"')
      // 此时应该还未闭合
      expect(accumulatedAfterWidget[0]).not.toContain('"}\n```')
    })

    it('chat 流中 widget_code 应该逐步增长', () => {
      const chunks = service.createChatStreamData()

      const codeLengths: number[] = []
      let accumulated = ''

      for (const chunk of chunks) {
        const parsed = JSON.parse(chunk)
        accumulated += parsed.content

        const match = accumulated.match(/"widget_code":"((?:[^"\\]|\\.)*)/)
        if (match) {
          const code = match[1].replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"')
          codeLengths.push(code.length)
        }
      }

      console.log('=== Chat 流 widget_code 长度变化 ===', codeLengths)

      // 验证长度在增长
      const uniqueLengths = [...new Set(codeLengths)]
      expect(uniqueLengths.length).toBeGreaterThan(2)
    })
  })
})
