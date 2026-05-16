import type { DagDef, NodeState } from './types'
import { isFinalState } from './types'

export type DagValidationError = string

/** 校验 DAG 拓扑：引用完整性、无环 */
export function validateDag(dag: DagDef): DagValidationError[] {
  const errors: DagValidationError[] = []
  const nodeIds = new Set(dag.nodes.map((n) => n.nodeId))

  for (const edge of dag.edges) {
    if (!nodeIds.has(edge.from)) {
      errors.push(`edge 引用了不存在的节点: ${edge.from}`)
    }
    if (!nodeIds.has(edge.to)) {
      errors.push(`edge 引用了不存在的节点: ${edge.to}`)
    }
  }

  for (const edge of dag.edges) {
    if (edge.from === edge.to) {
      errors.push(`自环: ${edge.from}`)
    }
  }

  if (nodeIds.size > 0 && errors.length === 0) {
    const adj = buildAdjMap(dag)
    const WHITE = 0, GRAY = 1, BLACK = 2
    const color: Record<string, number> = {}
    for (const id of nodeIds) color[id] = WHITE

    function dfs(node: string): boolean {
      color[node] = GRAY
      for (const next of adj[node] ?? []) {
        if (color[next] === GRAY) return true
        if (color[next] === WHITE && dfs(next)) return true
      }
      color[node] = BLACK
      return false
    }

    for (const id of nodeIds) {
      if (color[id] === WHITE && dfs(id)) {
        errors.push('DAG 存在环')
        break
      }
    }
  }

  return errors
}

/** 给定各节点状态，计算哪些 wt 节点可以开始执行 */
export function resolveReadyNodes(
  dag: DagDef,
  states: Record<string, NodeState>,
): string[] {
  const deps = buildDepMap(dag)
  const ready: string[] = []

  for (const node of dag.nodes) {
    const state = states[node.nodeId]
    if (state !== undefined && state !== 'wt') continue
    const nodeDeps = deps[node.nodeId] ?? []
    const allDepsDone = nodeDeps.every((dep) => {
      const s = states[dep]
      return s !== undefined && isFinalState(s)
    })
    if (allDepsDone) {
      ready.push(node.nodeId)
    }
  }

  return ready
}

/** 构建前序依赖 Map：nodeId → [依赖的 nodeId 列表] */
export function buildDepMap(dag: DagDef): Record<string, string[]> {
  const deps: Record<string, string[]> = {}
  for (const node of dag.nodes) {
    deps[node.nodeId] = []
  }
  for (const edge of dag.edges) {
    deps[edge.to]?.push(edge.from)
  }
  return deps
}

/** 构建邻接 Map：nodeId → [后继 nodeId 列表] */
function buildAdjMap(dag: DagDef): Record<string, string[]> {
  const adj: Record<string, string[]> = {}
  for (const node of dag.nodes) {
    adj[node.nodeId] = []
  }
  for (const edge of dag.edges) {
    adj[edge.from]?.push(edge.to)
  }
  return adj
}

/** 获取节点的后继节点列表 */
export function getSuccessors(dag: DagDef, nodeId: string): string[] {
  const adj = buildAdjMap(dag)
  return adj[nodeId] ?? []
}
