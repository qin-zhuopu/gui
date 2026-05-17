// ============================================================
// 财务月结 · 类型定义
// ============================================================

/** 任务状态机 */
export type TaskState = 'wt' | 'rn' | 'dn' | 'err' | 'skip'

/** 任务类型 */
export type TaskType = 'manual' | 'lg' | 'rpa'

/** 任务定义 */
export interface TaskDef {
  id: string          // 'Z10'..'Z53'
  name: string
  type: TaskType
  phase: 1 | 2 | 3 | 4 | 5
  group?: 'A' | 'B' | 'C'  // Phase 2 checks only
}

// ============================================================
// 聊天消息
// ============================================================

export type MessageRole = 'ai' | 'user' | 'system' | 'stage'

export interface ActionButton {
  id: string
  label: string
  variant?: 'primary' | 'default' | 'danger'
}

export interface ChatMessage {
  id: string
  role: MessageRole
  content: string
  html?: boolean
  timestamp: number
  actions?: ActionButton[]
  taskId?: string     // 关联的任务ID
  phase?: number      // role=stage 时使用
}

// ============================================================
// 右侧面板 Tab
// ============================================================

export interface PanelTab {
  id: string
  label: string
  widget_code: string      // HTML string, rendered by WidgetRenderer
  active?: boolean
}

// ============================================================
// 凭证 & 日志
// ============================================================

export interface VoucherEntry {
  id: string
  desc: string
  amt: string
}

export interface TaskLogEntry {
  id: string
  name: string
  status: string
  detail: string
  time: string
}

// ============================================================
// SSE 事件协议
// ============================================================

export type SSEEventType =
  | 'chat:message'
  | 'chat:stage'
  | 'chat:actions'
  | 'chat:typing'
  | 'tab:update'
  | 'tab:activate'
  | 'task:state'
  | 'workflow:complete'
  | 'done'

export interface SSEEvent {
  type: SSEEventType
  [key: string]: unknown
}

// 具体事件 payload
export interface ChatMessageEvent extends SSEEvent {
  type: 'chat:message'
  role: MessageRole
  content: string
  html?: boolean
}

export interface ChatStageEvent extends SSEEvent {
  type: 'chat:stage'
  phase: number
}

export interface ChatActionsEvent extends SSEEvent {
  type: 'chat:actions'
  taskId: string
  content: string
  actions: ActionButton[]
}

export interface ChatTypingEvent extends SSEEvent {
  type: 'chat:typing'
  show: boolean
}

export interface TabUpdateEvent extends SSEEvent {
  type: 'tab:update'
  tab: PanelTab
}

export interface TabActivateEvent extends SSEEvent {
  type: 'tab:activate'
  tabId: string
}

export interface TaskStateEvent extends SSEEvent {
  type: 'task:state'
  taskId: string
  state: TaskState
}

export interface WorkflowCompleteEvent extends SSEEvent {
  type: 'workflow:complete'
}

// ============================================================
// 待办列表 (GET /todos)
// ============================================================

export interface CompanyTodo {
  companyCode: string
  companyName: string
  progress: number          // 0-100
  status: 'not_started' | 'in_progress' | 'completed' | 'blocked'
  statusText: string
  currentNode?: string
}

// ============================================================
// 持久化状态
// ============================================================

export interface PersistedState {
  taskStates: Record<string, TaskState>
  currentUser: string
  currentCompany: { code: string; name: string } | null
  startTime: number
  vouchers: VoucherEntry[]
  skippedItems: string[]
  taskLog: TaskLogEntry[]
  messages: ChatMessage[]
  tabs: PanelTab[]
  activeTabId: string
  savedAt: number
}

// ============================================================
// 阶段名称
// ============================================================

export const PHASES: Record<number, string> = {
  1: '① 记账与审核',
  2: '② 总账检查',
  3: '③ 稽核与重估',
  4: '④ INTER导入',
  5: '⑤ 报表出具'
}
