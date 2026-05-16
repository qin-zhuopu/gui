import type { DagDef, MainTask, NodeNotify, NodeState, SubTask, TransitionEvent } from './types'
import { transition } from './state-machine'
import { buildDepMap, resolveReadyNodes, validateDag } from './dag-engine'

/** 节点执行结果 */
export interface NodeResult {
  nodeId: string
  event: TransitionEvent
  data?: Record<string, unknown>
}

/** 通知回调 */
export type NotifyCallback = (notify: NodeNotify) => void

/** 节点完成回调（auto 节点完成时通知） */
export type NodeDoneCallback = (nodeId: string, name: string, state: NodeState) => void

/** 节点执行器 — 由业务层注入 */
export type NodeExecutor = (
  nodeId: string,
  taskType: string,
) => Promise<NodeResult>

export interface DagRunnerOptions {
  dag: DagDef
  taskId: string
  executor: NodeExecutor
  onNotify: NotifyCallback
  onNodeDone?: NodeDoneCallback
  optionLabels: Record<string, { approve: string; skip: string; retry?: string }>
}

export class DagRunner {
  private dag: DagDef
  private taskId: string
  private executor: NodeExecutor
  private onNotify: NotifyCallback
  private onNodeDone?: NodeDoneCallback
  private optionLabels: Record<string, { approve: string; skip: string; retry?: string }>
  private task: MainTask
  private nodeMap: Map<string, SubTask>
  private running: Set<string> = new Set()

  constructor(options: DagRunnerOptions) {
    const errors = validateDag(options.dag)
    if (errors.length > 0) {
      throw new Error(`DAG 校验失败: ${errors.join('; ')}`)
    }

    this.dag = options.dag
    this.taskId = options.taskId
    this.executor = options.executor
    this.onNotify = options.onNotify
    this.onNodeDone = options.onNodeDone
    this.optionLabels = options.optionLabels

    const deps = buildDepMap(options.dag)
    this.task = {
      taskId: options.taskId,
      nodes: options.dag.nodes.map((n) => ({
        nodeId: n.nodeId,
        name: n.name,
        taskType: n.taskType,
        state: 'wt' as NodeState,
        dependencies: deps[n.nodeId] ?? [],
        data: {},
      })),
      data: {},
      createdAt: new Date().toISOString(),
    }

    this.nodeMap = new Map(this.task.nodes.map((n) => [n.nodeId, n]))
  }

  getTask(): MainTask {
    return structuredClone(this.task)
  }

  getNode(nodeId: string): SubTask | undefined {
    return this.nodeMap.get(nodeId)
  }

  /** 检查是否所有节点都已完成 */
  isComplete(): boolean {
    return this.task.nodes.every(n => n.state === 'dn' || n.state === 'skip')
  }

  reset(): void {
    for (const node of this.task.nodes) {
      node.state = 'wt'
      node.data = {}
    }
  }

  async start(): Promise<void> {
    await this.runReadyNodes()
  }

  async submit(nodeId: string, decision: 'approve' | 'skip' | 'retry', remark = ''): Promise<SubTask> {
    const node = this.nodeMap.get(nodeId)
    if (!node) throw new Error(`节点不存在: ${nodeId}`)
    if (node.state !== 'pending_human') {
      throw new Error(`节点 ${nodeId} 当前状态 ${node.state}，无法提交决策`)
    }

    node.state = transition(node.state, decision)
    node.data = { ...node.data, remark, decidedAt: new Date().toISOString() }

    await this.runReadyNodes()

    return structuredClone(node)
  }

  private async runReadyNodes(): Promise<void> {
    const states: Record<string, NodeState> = {}
    for (const node of this.task.nodes) {
      states[node.nodeId] = node.state
    }

    const ready = resolveReadyNodes(this.dag, states)
    // 过滤掉已经不是 wt 的节点（并行竞争保护）
    const actualReady = ready.filter(id => this.nodeMap.get(id)!.state === 'wt')
    if (actualReady.length === 0) return

    await Promise.all(actualReady.map((nodeId) => this.executeNode(nodeId)))
  }

  private async executeNode(nodeId: string): Promise<void> {
    const node = this.nodeMap.get(nodeId)!

    // 防止并行路径重复执行同一节点
    if (node.state !== 'wt') return
    if (this.running.has(nodeId)) return
    this.running.add(nodeId)

    try {
      const result = await this.executor(nodeId, node.taskType)

      node.state = transition(node.state, result.event)
      if (result.data) node.data = { ...node.data, ...result.data }

      if (node.state === 'pending_human') {
        const labels = this.optionLabels[node.taskType] ?? { approve: '确认', skip: '跳过' }
        const options: NodeNotify['options'] = {
          approve: { label: labels.approve },
          skip: { label: labels.skip },
        }
        if (labels.retry) options.retry = { label: labels.retry }

        this.onNotify({
          taskId: this.taskId,
          nodeId,
          nodeName: node.name,
          state: 'pending_human',
          taskType: node.taskType,
          options,
          data: node.data,
        })
        return
      }

      // 节点完成，通知外部
      this.onNodeDone?.(nodeId, node.name, node.state)

      // 继续推进后续节点
      await this.runReadyNodes()
    } catch (err) {
      node.state = 'pending_human'
      node.data = { ...node.data, error: String(err) }
      this.onNotify({
        taskId: this.taskId,
        nodeId,
        nodeName: node.name,
        state: 'pending_human',
        taskType: node.taskType,
        options: {
          approve: { label: '重试' },
          skip: { label: '跳过' },
        },
        data: node.data,
      })
    } finally {
      this.running.delete(nodeId)
    }
  }
}
