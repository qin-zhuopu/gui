/** 状态机状态 */
export type NodeState = 'wt' | 'pending_human' | 'dn' | 'skip'

/** 状态机转换事件 */
export type TransitionEvent = 'auto_complete' | 'need_human' | 'approve' | 'skip' | 'retry'

/** DAG 节点定义 */
export interface DagNodeDef {
  nodeId: string
  name: string
  /** 该节点使用的任务类型 */
  taskType: string
}

/** DAG 边（依赖关系） */
export interface DagEdge {
  from: string
  to: string
}

/** DAG 定义 */
export interface DagDef {
  nodes: DagNodeDef[]
  edges: DagEdge[]
}

/** 子任务实例 */
export interface SubTask {
  nodeId: string
  name: string
  taskType: string
  state: NodeState
  dependencies: string[]
  data: Record<string, unknown>
}

/** 主任务实例 */
export interface MainTask {
  taskId: string
  nodes: SubTask[]
  data: Record<string, unknown>
  createdAt: string
}

/** 提交决策 */
export interface SubmitDecision {
  taskId: string
  nodeId: string
  decision: 'approve' | 'skip' | 'retry'
  remark: string
}

/** 节点通知（系统 → 前端） */
export interface NodeNotify {
  taskId: string
  nodeId: string
  nodeName: string
  state: 'pending_human'
  taskType: string
  options: {
    approve: { label: string }
    skip: { label: string }
    retry?: { label: string }
  }
  data: Record<string, unknown>
}

/** 合法状态转换表 */
const TRANSITIONS: Record<NodeState, TransitionEvent[]> = {
  wt: ['auto_complete', 'need_human'],
  pending_human: ['approve', 'skip', 'retry'],
  dn: [],
  skip: [],
}

/** 检查转换是否合法 */
export function isValidTransition(from: NodeState, event: TransitionEvent): boolean {
  return TRANSITIONS[from]?.includes(event) ?? false
}

/** 终态判断 */
export function isFinalState(state: NodeState): boolean {
  return state === 'dn' || state === 'skip'
}
