import type {
  Action, DagDef, MainTask, NodeContext, NodeDef, NodeDoneCallback,
  NodeExecutor, NodeNotifyInfo, NodeResult, NotifyCallback, SubTask,
} from './types'
import { transition } from './state-machine'
import { buildDepMap, resolveReadyNodes, validateDag } from './dag-engine'
import type { DagPersistence } from './persistence'

export interface DagRunnerOptions {
  dag: DagDef
  taskId: string
  executor: NodeExecutor
  onNotify: NotifyCallback
  onNodeDone?: NodeDoneCallback
  persistence?: DagPersistence
}

export class DagRunner {
  private dag: DagDef
  private taskId: string
  private executor: NodeExecutor
  private onNotify: NotifyCallback
  private onNodeDone?: NodeDoneCallback
  private persistence?: DagPersistence
  private task: MainTask
  private nodeMap: Map<string, SubTask>
  private nodeDefMap: Map<string, NodeDef>
  private running: Set<string> = new Set()

  constructor(options: DagRunnerOptions) {
    const errors = validateDag(options.dag)
    if (errors.length > 0) {
      throw new Error(`DAG validation failed: ${errors.join('; ')}`)
    }

    this.dag = options.dag
    this.taskId = options.taskId
    this.executor = options.executor
    this.onNotify = options.onNotify
    this.onNodeDone = options.onNodeDone
    this.persistence = options.persistence

    this.nodeDefMap = new Map(options.dag.nodes.map(n => [n.nodeId, n]))
    const deps = buildDepMap(options.dag)

    this.task = {
      taskId: options.taskId,
      nodes: options.dag.nodes.map(n => ({
        nodeId: n.nodeId,
        name: n.name,
        type: n.type,
        state: n.initialState,
        dependencies: deps[n.nodeId] ?? [],
        data: { ...(n.data ?? {}) },
        nodeDef: n,
      })),
      data: {},
      createdAt: new Date().toISOString(),
    }

    this.nodeMap = new Map(this.task.nodes.map(n => [n.nodeId, n]))
  }

  /** 从持久化层恢复 DagRunner 实例 */
  static restore(
    dag: DagDef,
    taskId: string,
    persistence: DagPersistence,
    options: Omit<DagRunnerOptions, 'dag' | 'taskId' | 'persistence'>,
  ): DagRunner | null {
    const saved = persistence.loadTask(taskId)
    if (!saved) return null

    const runner = new DagRunner({ dag, taskId, persistence, ...options })

    // 用持久化的状态覆盖初始化状态
    for (const savedNode of saved.nodes) {
      const node = runner.nodeMap.get(savedNode.nodeId)
      if (node) {
        node.state = savedNode.state
        node.data = savedNode.data
      }
    }

    return runner
  }

  getTask(): MainTask {
    return structuredClone(this.task)
  }

  getNode(nodeId: string): SubTask | undefined {
    return this.nodeMap.get(nodeId)
  }

  getAvailableActions(nodeId: string): Action[] {
    const node = this.nodeMap.get(nodeId)
    if (!node) return []
    const nodeDef = this.nodeDefMap.get(nodeId)
    if (!nodeDef) return []
    const stateTransitions = nodeDef.transitions[node.state]
    if (!stateTransitions) return []
    return Object.entries(stateTransitions).map(([event, targetState]) => ({ event, targetState }))
  }

  isComplete(): boolean {
    return this.task.nodes.every(n => {
      const def = this.nodeDefMap.get(n.nodeId)
      return def ? def.finalStates.includes(n.state) : false
    })
  }

  reset(): void {
    for (const node of this.task.nodes) {
      const def = this.nodeDefMap.get(node.nodeId)
      node.state = def?.initialState ?? 'idle'
      node.data = { ...(def?.data ?? {}) }
    }
    this.flushTask()
  }

  async start(): Promise<void> {
    await this.runReadyNodes()
    this.flushTask()
  }

  async submit(nodeId: string, event: string, data?: Record<string, unknown>): Promise<SubTask> {
    const node = this.nodeMap.get(nodeId)
    if (!node) throw new Error(`Node not found: ${nodeId}`)
    const nodeDef = this.nodeDefMap.get(nodeId)!
    const stateTransitions = nodeDef.transitions[node.state]
    if (!stateTransitions || !(event in stateTransitions)) {
      throw new Error(`Node ${nodeId} state ${node.state} cannot accept event ${event}`)
    }

    node.state = transition(nodeDef.transitions, node.state, event)
    if (data) node.data = { ...node.data, ...data }

    await this.runReadyNodes()
    this.flushTask()
    return structuredClone(node)
  }

  private async runReadyNodes(): Promise<void> {
    // skip 传播：检查是否有 dep skip → 自身 skip
    this.propagateSkips()

    const states: Record<string, string> = {}
    for (const node of this.task.nodes) states[node.nodeId] = node.state

    const ready = resolveReadyNodes(this.dag, states)
    const actualReady = ready.filter(id => {
      const node = this.nodeMap.get(id)!
      const def = this.nodeDefMap.get(id)!
      return node.state === def.initialState
    })
    if (actualReady.length === 0) return

    await Promise.all(actualReady.map(id => this.executeNode(id)))
  }

  private propagateSkips(): void {
    let changed = true
    while (changed) {
      changed = false
      for (const node of this.task.nodes) {
        const def = this.nodeDefMap.get(node.nodeId)!
        if (def.skipPolicy !== 'propagate') continue
        if (!def.finalStates.includes(node.state)) continue
        if (node.state !== 'skip') continue
        // 已经是 skip 了，找下游
        const successors = this.getSuccessorNodes(node.nodeId)
        for (const succ of successors) {
          const succDef = this.nodeDefMap.get(succ.nodeId)!
          if (succDef.skipPolicy !== 'propagate') continue
          if (succ.state !== succDef.initialState) continue
          succ.state = 'skip'
          changed = true
        }
      }
    }
  }

  private getSuccessorNodes(nodeId: string): SubTask[] {
    const result: SubTask[] = []
    for (const edge of this.dag.edges) {
      if (edge.from === nodeId) {
        const node = this.nodeMap.get(edge.to)
        if (node) result.push(node)
      }
    }
    return result
  }

  private async executeNode(nodeId: string): Promise<void> {
    const node = this.nodeMap.get(nodeId)!
    const nodeDef = this.nodeDefMap.get(nodeId)!

    if (node.state !== nodeDef.initialState) return
    if (this.running.has(nodeId)) return
    this.running.add(nodeId)

    try {
      const ctx: NodeContext = {
        nodeId,
        nodeName: node.name,
        state: node.state,
        data: node.data,
        nodeDef,
      }
      const result: NodeResult = await this.executor(ctx)

      node.state = transition(nodeDef.transitions, node.state, result.event)
      if (result.data) node.data = { ...node.data, ...result.data }

      // 如果新状态仍有出边转换，通知业务层
      const newStateTransitions = nodeDef.transitions[node.state]
      const isBlocking = newStateTransitions && Object.keys(newStateTransitions).length > 0
      if (isBlocking) {
        this.onNotify({
          taskId: this.taskId,
          nodeId,
          nodeName: node.name,
          state: node.state,
          nodeDef,
          data: node.data,
        })
        this.flushNode(nodeId)
        return
      }

      this.onNodeDone?.(nodeId, node.name, node.state)
      await this.runReadyNodes()
    } catch (err) {
      this.onNotify({
        taskId: this.taskId,
        nodeId,
        nodeName: node.name,
        state: node.state,
        nodeDef,
        data: { ...node.data, error: String(err) },
      })
    } finally {
      this.running.delete(nodeId)
    }
  }

  private flushTask(): void {
    if (!this.persistence) return
    this.persistence.saveTask(this.task)
  }

  private flushNode(nodeId: string): void {
    if (!this.persistence) return
    const node = this.nodeMap.get(nodeId)
    if (node) this.persistence.saveNode(this.taskId, node)
  }
}
