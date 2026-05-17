/**
 * 纯聊天模式 composable
 *
 * 核心逻辑：
 * 1. 用户输入文本 → 发送到后端
 * 2. 后端返回纯 Markdown SSE 流 → 前端拼接渲染
 * 3. widget 中的按钮通过 postMessage → 发起新 SSE 流
 *
 * 前端不维护业务状态，只管渲染和转发。
 */

import { ref, onMounted, onUnmounted } from 'vue'

const API_PORT = import.meta.env.VITE_DEV_SERVER_PORT || 3001
const API_BASE = `http://localhost:${API_PORT}/api/monthly-close`

export interface ChatMsg {
  id: string
  role: 'ai' | 'user'
  content: string
  streaming: boolean
  timestamp: number
}

let msgCounter = 0
function genId(): string {
  return 'msg-' + (++msgCounter) + '-' + Date.now().toString(36)
}

export function useMonthlyCloseChat() {
  const messages = ref<ChatMsg[]>([])
  const isStreaming = ref(false)
  const currentCompany = ref<{ code: string; name: string } | null>(null)

  /** 消费纯文本 SSE 流，实时拼接 content */
  async function openStream(url: string) {
    const msg: ChatMsg = {
      id: genId(),
      role: 'ai',
      content: '',
      streaming: true,
      timestamp: Date.now(),
    }
    messages.value.push(msg)
    isStreaming.value = true

    try {
      const res = await fetch(url)
      if (!res.ok || !res.body) {
        msg.content = '连接失败，请重试。'
        msg.streaming = false
        isStreaming.value = false
        return
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })

        // 按完整行解析
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6)
            if (data === '[DONE]') {
              msg.streaming = false
              isStreaming.value = false
              return
            }
            if (data.startsWith('[ERROR]')) {
              msg.content += `\n⚠️ ${data}\n`
              continue
            }
            // data 是 JSON 编码的 token，解析后直接拼接
            try {
              msg.content += JSON.parse(data)
            } catch {
              msg.content += data
            }
          }
        }
      }

      msg.streaming = false
      isStreaming.value = false
    } catch (e) {
      console.error('SSE 流错误:', e)
      msg.content += '\n⚠️ 连接中断'
      msg.streaming = false
      isStreaming.value = false
    }
  }

  /** 用户发送消息（文本输入） */
  function startChat(text: string) {
    if (isStreaming.value) return

    // 添加用户消息
    messages.value.push({
      id: genId(),
      role: 'user',
      content: text,
      streaming: false,
      timestamp: Date.now(),
    })

    // 发起 SSE 流
    const url = `${API_BASE}/chat/start?message=${encodeURIComponent(text)}`
    openStream(url)
  }

  /** 处理 widget 中按钮的 postMessage */
  function handlePostMessage(e: MessageEvent) {
    if (e.data?.type === 'action' && e.data.actionId) {
      const actionId = e.data.actionId as string
      if (isStreaming.value) return

      // 如果是选择公司，记录当前公司
      if (actionId.startsWith('select-company-')) {
        const code = actionId.replace('select-company-', '')
        currentCompany.value = { code, name: code }
      }

      // 添加用户消息（显示操作标识）
      messages.value.push({
        id: genId(),
        role: 'user',
        content: actionId,
        streaming: false,
        timestamp: Date.now(),
      })

      // 发起新 SSE 流
      const companyCode = currentCompany.value?.code || ''
      const url = `${API_BASE}/chat/action?companyCode=${encodeURIComponent(companyCode)}&actionId=${encodeURIComponent(actionId)}`
      openStream(url)
    }
  }

  /** 手动发送操作（备用） */
  function sendAction(actionId: string) {
    if (isStreaming.value) return
    handlePostMessage({ data: { type: 'action', actionId } } as any)
  }

  /** 重置对话 */
  function reset() {
    messages.value = []
    msgCounter = 0
    isStreaming.value = false
    currentCompany.value = null
  }

  // 生命周期：监听 postMessage
  onMounted(() => {
    window.addEventListener('message', handlePostMessage)
  })

  onUnmounted(() => {
    window.removeEventListener('message', handlePostMessage)
  })

  return {
    messages,
    isStreaming,
    currentCompany,
    startChat,
    sendAction,
    reset,
  }
}
