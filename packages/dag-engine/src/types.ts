/** DAG 节点定义 — 每个节点拥有独立的状态机 */
export interface NodeDef {
  nodeId: string
  name: string
  /** 不透明字符串，由业务层定义：'code', 'human', 'auto', 'manual-confirm' 等 */
  type: string
  /** 节点初始状态 */
  initialState: string
  /** 每个节点的转换表：{ 当前状态: { 事件: 目标状态 } } */
  transitions: Record<string, Record<string, string>>
  /** 终态列表 — 到达这些状态后解除下游依赖 */
  finalStates: string[]
  /** skip 传播策略 */
  skipPolicy: 'propagate' | 'proceed'
  /** 业务自定义 payload */
  data?: Record<string, unknown>
}

/** DAG 边（依赖关系） */
export interface DagEdge {
  from: string
  to: string
}

/** DAG 定义 */
export interface DagDef {
  nodes: NodeDef[]
  edges: DagEdge[]
}

/** 运行时节点快照 */
export interface SubTask {
  nodeId: string
  name: string
  type: string
  state: string
  dependencies: string[]
  data: Record<string, unknown>
  nodeDef: NodeDef
}

/** 主任务实例 */
export interface MainTask {
  taskId: string
  nodes: SubTask[]
  data: Record<string, unknown>
  createdAt: string
}

/** 节点执行上下文（引擎 → executor） */
export interface NodeContext {
  nodeId: string
  nodeName: string
  state: string
  data: Record<string, unknown>
  nodeDef: NodeDef
}

/** 节点执行结果（executor → 引擎） */
export interface NodeResult {
  event: string
  data?: Record<string, unknown>
}

/** 节点执行器 — 业务层注入 */
export type NodeExecutor = (ctx: NodeContext) => Promise<NodeResult>

/** 引擎 → 业务层通知 */
export interface NodeNotifyInfo {
  taskId: string
  nodeId: string
  nodeName: string
  state: string
  nodeDef: NodeDef
  data: Record<string, unknown>
}

/** 当前节点可用操作 */
export interface Action {
  event: string
  targetState: string
}

export type NotifyCallback = (info: NodeNotifyInfo) => void
export type NodeDoneCallback = (nodeId: string, name: string, state: string) => void
