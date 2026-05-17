/**
 * DAG 驱动的月结聊天 composable
 *
 * 核心逻辑：
 * 1. 通过 SSE 长连接接收后端推送（notify/node_done/task_complete）
 * 2. 用户操作通过 HTTP POST 提交决策
 * 3. 前端只负责渲染消息和转发操作，不维护业务状态
 */

import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useEventSource } from './useEventSource'
import type { SSEEventHandler } from './useEventSource'

const API_PORT = import.meta.env.VITE_DEV_SERVER_PORT || 3001
const API_BASE = `http://localhost:${API_PORT}/api/mc`

export interface ChatMsg {
  id: string
  role: 'ai' | 'user' | 'system'
  content: string
  /** 操作按钮（notify 消息附带） */
  actions?: ActionButton[]
  timestamp: number
}

export interface ActionButton {
  id: string
  label: string
  variant?: 'primary' | 'default' | 'danger'
}

/** 公司任务摘要 */
interface CompanyTaskSummary {
  companyCode: string
  companyName: string
  taskId: string
  nodeCount: number
  pendingHumanNodes: string[]
  completedNodes: number
  skippedNodes: number
}

let msgCounter = 0
function genId(): string {
  return 'msg-' + (++msgCounter) + '-' + Date.now().toString(36)
}

/** 构建决策卡片 HTML（数据区 + 备注 + 按钮，完整卡片） */
function buildNotifyCard(params: {
  nodeId: string
  nodeName: string
  companyCode: string
  error?: string
  retryCount?: number
  widgetHtml: string
  options: { approve?: { label: string }; skip?: { label: string }; retry?: { label: string } }
}): string {
  const { nodeId, nodeName, companyCode, error, widgetHtml, options } = params

  const statusTag = error
    ? `<span data-testid="card-status-${nodeId}" style="background:#fce4ec;color:#c62828;font-size:10px;padding:2px 6px;border-radius:3px;margin-left:8px">异常</span>`
    : `<span data-testid="card-status-${nodeId}" style="background:#e8f5e9;color:#2e7d32;font-size:10px;padding:2px 6px;border-radius:3px;margin-left:8px">待确认</span>`

  const buttons: string[] = []
  if (options.approve) {
    buttons.push(`<button data-testid="card-btn-approve-${nodeId}" style="padding:6px 14px;background:#e8600a;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px" onclick="submitDecision('approve')">${options.approve.label}</button>`)
  }
  if (options.retry) {
    buttons.push(`<button data-testid="card-btn-retry-${nodeId}" style="padding:6px 14px;border:1px solid #d0d0d0;background:#fff;border-radius:4px;cursor:pointer;font-size:12px" onclick="submitDecision('retry')">${options.retry.label}</button>`)
  }
  if (options.skip) {
    buttons.push(`<button data-testid="card-btn-skip-${nodeId}" style="padding:6px 14px;border:1px solid #c62828;color:#c62828;background:#fff;border-radius:4px;cursor:pointer;font-size:12px" onclick="submitDecision('skip')">${options.skip.label}</button>`)
  }

  const scriptClose = '</scr' + 'ipt>'

  return `<div data-testid="card-${nodeId}" style="border:1px solid #e8e8e8;border-radius:8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif">
  <div data-testid="card-header-${nodeId}" style="padding:10px 12px;border-bottom:1px solid #f0f0f0;display:flex;align-items:center">
    <span data-testid="card-badge-${nodeId}" style="background:#e8600a;color:#fff;font-size:10px;padding:2px 6px;border-radius:3px;font-weight:600">${nodeId}</span>
    <span data-testid="card-name-${nodeId}" style="font-size:13px;font-weight:500;margin-left:8px;color:#333">${nodeName}</span>
    ${statusTag}
  </div>
  <div data-testid="card-body-${nodeId}" style="padding:10px 12px">
    ${widgetHtml}
  </div>
  <div data-testid="card-footer-${nodeId}" style="padding:10px 12px;border-top:1px solid #f0f0f0;background:#fafafa">
    <input data-testid="card-remark-${nodeId}" type="text" id="remark-${nodeId}" placeholder="备注（选填）" style="width:100%;padding:6px 10px;border:1px solid #e0e0e0;border-radius:4px;font-size:11px;margin-bottom:8px;outline:none;box-sizing:border-box" onfocus="this.style.borderColor='#e8600a'" onblur="this.style.borderColor='#e0e0e0'" />
    <div data-testid="card-actions-${nodeId}" style="display:flex;gap:8px;flex-wrap:wrap">
      ${buttons.join('')}
    </div>
  </div>
</div>
<script>
function submitDecision(decision) {
  var remark = document.getElementById('remark-${nodeId}').value || '';
  parent.postMessage({type:'action', actionId: decision + ':${companyCode}:${nodeId}', remark: remark}, '*');
}
${scriptClose}`
}

export function useDagChat() {
  const messages = ref<ChatMsg[]>([])
  const currentCompany = ref<{ code: string; name: string } | null>(null)
  const todos = ref<CompanyTaskSummary[]>([])
  const initialized = ref(false)
  const loading = ref(false)

  /** 添加 AI 消息 */
  function addAiMsg(content: string, actions?: ActionButton[]): void {
    messages.value.push({
      id: genId(),
      role: 'ai',
      content,
      actions,
      timestamp: Date.now(),
    })
  }

  /** 添加系统消息 */
  function addSystemMsg(content: string): void {
    messages.value.push({
      id: genId(),
      role: 'system',
      content,
      timestamp: Date.now(),
    })
  }

  /** 添加用户消息 */
  function addUserMsg(content: string): void {
    messages.value.push({
      id: genId(),
      role: 'user',
      content,
      timestamp: Date.now(),
    })
  }

  /** SSE 事件处理 */
  const handleSSEEvent: SSEEventHandler = (type, data: any) => {
    switch (type) {
      case 'connected':
        if (data.todos) {
          todos.value = data.todos
        }
        break

      case 'notify': {
        // 节点需要人工决策 — 用后端推送的 widgetHtml 渲染决策卡片
        const { companyCode, nodeId, nodeName, taskType, options, data: nodeData } = data
        if (currentCompany.value?.code !== companyCode) break

        // 构建消息内容：show-widget 卡片（展示完整数据）
        let content = ''
        if (nodeData?.widgetHtml) {
          const cardHtml = buildNotifyCard({
            nodeId,
            nodeName,
            companyCode,
            error: nodeData.error as string | undefined,
            retryCount: nodeData.retryCount as number | undefined,
            widgetHtml: nodeData.widgetHtml as string,
            options,
          })
          const widgetJson = JSON.stringify({ title: '', widget_code: cardHtml })
          content = `**[${nodeId}] ${nodeName}**\n\n\`\`\`show-widget\n${widgetJson}\n\`\`\`\n`
        } else {
          content = `**[${nodeId}] ${nodeName}** 需要您确认。`
          if (nodeData?.error) content += `\n\n⚠️ ${nodeData.error}`
          if (nodeData?.instruction) content += `\n\n${nodeData.instruction}`
        }

        // 操作按钮：有 widget 卡片时按钮在 iframe 内，不需要外层重复
        let actions: ActionButton[] | undefined
        if (!nodeData?.widgetHtml) {
          actions = []
          if (options.approve) {
            actions.push({ id: `approve:${companyCode}:${nodeId}`, label: options.approve.label, variant: 'primary' })
          }
          if (options.retry) {
            actions.push({ id: `retry:${companyCode}:${nodeId}`, label: options.retry.label })
          }
          if (options.skip) {
            actions.push({ id: `skip:${companyCode}:${nodeId}`, label: options.skip.label, variant: 'danger' })
          }
        }

        addAiMsg(content, actions)
        break
      }

      case 'node_done': {
        const { companyCode, nodeId, name, state } = data
        if (currentCompany.value?.code !== companyCode) break
        const icon = state === 'dn' ? '✅' : '⏭'
        addSystemMsg(`${icon} **[${nodeId}]** ${name} 已完成`)
        break
      }

      case 'task_complete': {
        const { companyCode, companyName, nodeCount, skippedCount } = data
        if (currentCompany.value?.code !== companyCode) break
        addAiMsg(`🎉 **${companyName} (${companyCode}) 月结流程已全部完成**，共 ${nodeCount} 个节点，其中 ${skippedCount} 个跳过。如需继续，请处理下一家公司。`)
        break
      }

      case 'task_started': {
        const { companyCode, companyName } = data
        if (currentCompany.value?.code !== companyCode) break
        addAiMsg(`好的，正在启动 **${companyName}** 的月结流程。`)
        break
      }

      case 'task_reset':
        if (data.companies) {
          todos.value = data.companies
        }
        break
    }
  }

  // 建立 SSE 长连接
  const { connected, reconnectCount, reconnect } = useEventSource(handleSSEEvent)

  /** 初始化月结任务 */
  async function initTasks(): Promise<void> {
    loading.value = true
    try {
      const res = await fetch(`${API_BASE}/init`, { method: 'POST' })
      const result = await res.json()
      if (result.ok) {
        initialized.value = true
        todos.value = result.data

        const companies = result.data as CompanyTaskSummary[]
        let content = `月结任务已初始化。当前 ${companies.length} 家公司待处理：\n\n`

        // 用 show-widget 渲染公司列表卡片
        const rows = companies.map(c => {
          return `<div style="display:flex;align-items:center;padding:10px 12px;border:1px solid #e8e8e8;border-radius:8px;margin-bottom:6px;cursor:pointer;transition:all 0.15s" onmouseover="this.style.borderColor='#e8600a';this.style.boxShadow='0 2px 8px rgba(232,96,10,0.1)'" onmouseout="this.style.borderColor='#e8e8e8';this.style.boxShadow='none'" onclick="parent.postMessage({type:'action',actionId:'start-company-${c.companyCode}'},'*')"><div style="flex:1"><div style="font-weight:500;font-size:13px;color:#333">${c.companyName}</div><div style="font-size:11px;color:#999;margin-top:2px">编码：${c.companyCode} · ${c.nodeCount} 个节点</div></div><div style="padding:4px 12px;background:#e8600a;color:#fff;border-radius:4px;font-size:11px">开始月结</div></div>`
        }).join('')
        const widgetHtml = `<div style="padding:4px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif">${rows}</div>`
        const widgetJson = JSON.stringify({ title: '月结待办', widget_code: widgetHtml })
        content += '```show-widget\n' + widgetJson + '\n```\n'

        addAiMsg(content)
      }
    } finally {
      loading.value = false
    }
  }

  /** 启动某公司的月结 */
  async function startCompany(companyCode: string): Promise<void> {
    const company = todos.value.find(t => t.companyCode === companyCode)
    if (!company) {
      addAiMsg(`未找到公司编码 ${companyCode}，请确认后重试。`)
      return
    }

    currentCompany.value = { code: company.companyCode, name: company.companyName }
    addUserMsg(`处理 ${companyCode} 月结`)

    loading.value = true
    try {
      await fetch(`${API_BASE}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyCode }),
      })
    } finally {
      loading.value = false
    }
  }

  /** 提交决策（按钮点击） */
  async function submitAction(actionId: string): Promise<void> {
    const [decision, companyCode, nodeId] = actionId.split(':')
    if (!decision || !companyCode || !nodeId) return

    // 显示用户操作
    const labels: Record<string, string> = { approve: '确认完成', skip: '跳过', retry: '已修复请重试' }
    addUserMsg(`[${nodeId}] ${labels[decision] || decision}`)

    loading.value = true
    try {
      await fetch(`${API_BASE}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyCode, nodeId, decision }),
      })
    } finally {
      loading.value = false
    }
  }

  /** 处理用户文本输入 */
  async function handleInput(text: string): Promise<void> {
    const msg = text.trim()
    if (!msg) return

    // 意图识别
    if (/初始化|待办|任务列表/.test(msg)) {
      addUserMsg(msg)
      await initTasks()
      return
    }

    // 匹配公司编码
    const codeMatch = msg.match(/C\d{3}/i)
    if (codeMatch) {
      const code = codeMatch[0].toUpperCase()
      await startCompany(code)
      return
    }

    // 匹配"重置"
    if (/重置|重新开始/.test(msg)) {
      addUserMsg(msg)
      await resetTasks()
      return
    }

    // 默认
    addUserMsg(msg)
    if (!initialized.value) {
      addAiMsg('请先初始化月结任务。', [{ id: 'init', label: '初始化月结任务', variant: 'primary' }])
    } else {
      addAiMsg('请输入公司编码（如 C001）开始处理月结。')
    }
  }

  /** 重置所有任务 */
  async function resetTasks(): Promise<void> {
    loading.value = true
    try {
      const res = await fetch(`${API_BASE}/reset`, { method: 'POST' })
      const result = await res.json()
      if (result.ok) {
        messages.value = []
        msgCounter = 0
        currentCompany.value = null
        initialized.value = true
        todos.value = result.data
        addAiMsg('任务已重置。所有公司的月结流程已恢复到初始状态。')
      }
    } finally {
      loading.value = false
    }
  }

  /** 处理 widget iframe 中按钮的 postMessage */
  function handlePostMessage(e: MessageEvent) {
    if (e.data?.type === 'action' && e.data.actionId) {
      const actionId = e.data.actionId as string

      if (actionId.startsWith('start-company-')) {
        const code = actionId.replace('start-company-', '')
        startCompany(code)
        return
      }

      // 决策按钮（approve/skip/retry）
      submitAction(actionId)
    }
  }

  onMounted(() => {
    window.addEventListener('message', handlePostMessage)
  })

  onUnmounted(() => {
    window.removeEventListener('message', handlePostMessage)
  })

  return {
    messages,
    currentCompany,
    todos,
    initialized,
    loading,
    connected,
    reconnectCount,
    initTasks,
    startCompany,
    submitAction,
    handleInput,
    resetTasks,
    reconnect,
  }
}
