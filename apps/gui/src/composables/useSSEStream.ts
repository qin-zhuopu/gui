import { ref } from 'vue'
import { useMonthlyCloseStore } from '../stores/monthlyClose'
import type { SSEEvent, CompanyTodo } from '../types/monthly-close'

const API_PORT = import.meta.env.VITE_DEV_SERVER_PORT || 3001
const API_BASE = `http://localhost:${API_PORT}/api/monthly-close`

export function useSSEStream() {
  const store = useMonthlyCloseStore()
  const isStreaming = ref(false)

  /** 获取待办公司列表 */
  async function fetchTodos(): Promise<CompanyTodo[]> {
    try {
      const res = await fetch(`${API_BASE}/todos`)
      const data = await res.json()
      store.setTodos(data.companies || [])
      return data.companies || []
    } catch (e) {
      console.error('获取待办失败:', e)
      return []
    }
  }

  /** 解析 SSE 文本流中的事件 */
  function parseSSEText(text: string): SSEEvent[] {
    const events: SSEEvent[] = []
    const lines = text.split('\n')
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const data = line.slice(6).trim()
        if (!data || data === '[DONE]') continue
        try {
          const parsed = JSON.parse(data)
          if (parsed.type) {
            events.push(parsed as SSEEvent)
          }
        } catch {
          // ignore parse errors
        }
      }
    }
    return events
  }

  /** 处理 SSE 响应流 */
  async function processSSEStream(response: Response) {
    const reader = response.body?.getReader()
    if (!reader) return

    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const events = parseSSEText(buffer)
      // 只处理完整事件（保留未完成的在 buffer 中）
      let lastCompleteIdx = buffer.length
      const lastDataIdx = buffer.lastIndexOf('data: ')
      if (lastDataIdx >= 0) {
        const afterData = buffer.slice(lastDataIdx)
        // 检查是否有换行符（说明这条 data 是完整的）
        if (!afterData.includes('\n')) {
          lastCompleteIdx = lastDataIdx
        }
      }

      const completeBuffer = buffer.slice(0, lastCompleteIdx)
      buffer = buffer.slice(lastCompleteIdx)

      const completeEvents = parseSSEText(completeBuffer)
      for (const event of completeEvents) {
        store.processEvent(event)
        if (event.type === 'done') {
          isStreaming.value = false
          return
        }
      }
    }

    // 处理 buffer 中剩余的数据
    if (buffer.trim()) {
      const remaining = parseSSEText(buffer)
      for (const event of remaining) {
        store.processEvent(event)
      }
    }
    isStreaming.value = false
  }

  /** 启动月结流程 */
  async function startWorkflow(companyCode: string) {
    isStreaming.value = true
    try {
      const res = await fetch(`${API_BASE}/start?companyCode=${encodeURIComponent(companyCode)}`)
      await processSSEStream(res)
    } catch (e) {
      console.error('启动月结失败:', e)
      isStreaming.value = false
    }
  }

  /** 发送用户操作 */
  async function sendAction(actionId: string) {
    const companyCode = store.currentCompany?.code
    if (!companyCode) return

    isStreaming.value = true
    store.setUserAction(actionId)

    try {
      const res = await fetch(`${API_BASE}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionId, companyCode }),
      })
      await processSSEStream(res)
    } catch (e) {
      console.error('操作失败:', e)
      isStreaming.value = false
    }
  }

  /** 断开连接 */
  function disconnect() {
    isStreaming.value = false
  }

  return {
    isStreaming,
    fetchTodos,
    startWorkflow,
    sendAction,
    disconnect,
  }
}
