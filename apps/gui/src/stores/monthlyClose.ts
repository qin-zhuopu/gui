import { defineStore } from 'pinia'
import type {
  ChatMessage,
  PanelTab,
  TaskState,
  VoucherEntry,
  TaskLogEntry,
  SSEEvent,
  CompanyTodo,
  PersistedState,
  ActionButton,
} from '../types/monthly-close'

const STORE_KEY = 'glme_v4_state'

function genId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

interface MonthlyCloseState {
  // 待办列表
  todos: CompanyTodo[]
  todosLoaded: boolean

  // 聊天
  messages: ChatMessage[]

  // 任务状态
  taskStates: Record<string, TaskState>

  // 右侧面板
  tabs: PanelTab[]
  activeTabId: string

  // 工作流数据
  currentUser: string
  currentCompany: { code: string; name: string } | null
  startTime: number
  vouchers: VoucherEntry[]
  skippedItems: string[]
  taskLog: TaskLogEntry[]

  // 连接状态
  isStreaming: boolean
  awaitingAction: boolean
}

export const useMonthlyCloseStore = defineStore('monthlyClose', {
  state: (): MonthlyCloseState => ({
    todos: [],
    todosLoaded: false,
    messages: [],
    taskStates: {},
    tabs: [],
    activeTabId: '',
    currentUser: '',
    currentCompany: null,
    startTime: 0,
    vouchers: [],
    skippedItems: [],
    taskLog: [],
    isStreaming: false,
    awaitingAction: false,
  }),

  actions: {
    // ===== 事件处理 =====
    processEvent(event: SSEEvent) {
      switch (event.type) {
        case 'chat:message': {
          const e = event as SSEEvent & { role: string; content: string; html?: boolean }
          this.messages.push({
            id: genId(),
            role: e.role as ChatMessage['role'],
            content: e.content,
            html: e.html,
            timestamp: Date.now(),
          })
          break
        }
        case 'chat:stage': {
          const e = event as SSEEvent & { phase: number }
          this.messages.push({
            id: genId(),
            role: 'stage',
            content: String(e.phase),
            phase: e.phase,
            timestamp: Date.now(),
          })
          break
        }
        case 'chat:actions': {
          const e = event as SSEEvent & {
            taskId: string
            content: string
            actions: ActionButton[]
          }
          this.messages.push({
            id: genId(),
            role: 'ai',
            content: e.content,
            html: true,
            timestamp: Date.now(),
            actions: e.actions,
            taskId: e.taskId,
          })
          this.awaitingAction = true
          break
        }
        case 'chat:typing': {
          this.isStreaming = (event as SSEEvent & { show: boolean }).show
          break
        }
        case 'tab:update': {
          const e = event as SSEEvent & { tab: PanelTab }
          const idx = this.tabs.findIndex(t => t.id === e.tab.id)
          if (idx >= 0) {
            this.tabs[idx] = e.tab
          } else {
            this.tabs.push(e.tab)
          }
          this.activeTabId = e.tab.id
          break
        }
        case 'tab:activate': {
          const e = event as SSEEvent & { tabId: string }
          this.activeTabId = e.tabId
          break
        }
        case 'task:state': {
          const e = event as SSEEvent & { taskId: string; state: TaskState }
          this.taskStates[e.taskId] = e.state
          this.saveState()
          break
        }
        case 'workflow:complete': {
          this.isStreaming = false
          this.awaitingAction = false
          this.saveState()
          break
        }
        case 'done': {
          this.isStreaming = false
          break
        }
      }
    },

    // ===== 用户操作 =====
    sendMessage(role: ChatMessage['role'], content: string) {
      this.messages.push({
        id: genId(),
        role,
        content,
        timestamp: Date.now(),
      })
    },

    setUserAction(actionId: string) {
      this.awaitingAction = false
      this.sendMessage('user', actionId)
      // 禁用所有 action 按钮已在 ActionCard 组件中处理
    },

    // ===== 待办列表 =====
    setTodos(todos: CompanyTodo[]) {
      this.todos = todos
      this.todosLoaded = true
    },

    startCompany(company: { code: string; name: string }) {
      this.currentCompany = company
      this.startTime = Date.now()
      this.messages = []
      this.taskStates = {}
      this.tabs = []
      this.activeTabId = ''
      this.vouchers = []
      this.skippedItems = []
      this.taskLog = []
      this.isStreaming = true
      this.awaitingAction = false
    },

    // ===== 持久化 =====
    saveState() {
      try {
        const data: PersistedState = {
          taskStates: { ...this.taskStates },
          currentUser: this.currentUser,
          currentCompany: this.currentCompany ? { ...this.currentCompany } : null,
          startTime: this.startTime,
          vouchers: [...this.vouchers],
          skippedItems: [...this.skippedItems],
          taskLog: [...this.taskLog],
          messages: [...this.messages],
          tabs: this.tabs.map(t => ({ ...t })),
          activeTabId: this.activeTabId,
          savedAt: Date.now(),
        }
        localStorage.setItem(STORE_KEY, JSON.stringify(data))
      } catch {
        // ignore storage errors
      }
    },

    loadState(): boolean {
      try {
        const raw = localStorage.getItem(STORE_KEY)
        if (!raw) return false
        const s: PersistedState = JSON.parse(raw)
        // 24h expiry
        if (Date.now() - s.savedAt > 24 * 60 * 60 * 1000) {
          this.clearState()
          return false
        }
        this.taskStates = s.taskStates || {}
        this.currentUser = s.currentUser || ''
        this.currentCompany = s.currentCompany
        this.startTime = s.startTime
        this.vouchers = s.vouchers || []
        this.skippedItems = s.skippedItems || []
        this.taskLog = s.taskLog || []
        this.messages = s.messages || []
        this.tabs = s.tabs || []
        this.activeTabId = s.activeTabId || ''
        return !!this.currentCompany && Object.keys(this.taskStates).length > 0
      } catch {
        return false
      }
    },

    clearState() {
      try {
        localStorage.removeItem(STORE_KEY)
      } catch {
        // ignore
      }
    },

    resetAll() {
      this.clearState()
      this.messages = []
      this.taskStates = {}
      this.tabs = []
      this.activeTabId = ''
      this.currentCompany = null
      this.startTime = 0
      this.vouchers = []
      this.skippedItems = []
      this.taskLog = []
      this.isStreaming = false
      this.awaitingAction = false
    },

    // ===== Tab 操作 =====
    activateTab(tabId: string) {
      this.activeTabId = tabId
    },
  },
})
