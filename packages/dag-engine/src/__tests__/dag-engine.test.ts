/**
 * DAG 引擎单元测试
 *
 * 测试目标：validateDag, resolveReadyNodes, buildDepMap, getSuccessors
 */

import type { DagDef, NodeDef } from '../types'

describe('dag-engine', () => {
  let validateDag: (dag: DagDef) => string[]
  let resolveReadyNodes: (dag: DagDef, states: Record<string, string>) => string[]
  let buildDepMap: (dag: DagDef) => Record<string, string[]>
  let getSuccessors: (dag: DagDef, nodeId: string) => string[]

  beforeAll(async () => {
    const mod = await import('../dag-engine')
    validateDag = mod.validateDag
    resolveReadyNodes = mod.resolveReadyNodes
    buildDepMap = mod.buildDepMap
    getSuccessors = mod.getSuccessors
  })

  // ─── helpers ───

  const autoNode = (id: string, name = id): NodeDef => ({
    nodeId: id,
    name,
    type: 'auto',
    initialState: 'wt',
    transitions: { wt: { auto_complete: 'dn' } },
    finalStates: ['dn', 'skip'],
    skipPolicy: 'propagate',
  })

  const manualNode = (id: string, name = id): NodeDef => ({
    nodeId: id,
    name,
    type: 'manual',
    initialState: 'wt',
    transitions: {
      wt: { auto_complete: 'dn', need_human: 'pending_human' },
      pending_human: { approve: 'dn', skip: 'skip', retry: 'wt' },
    },
    finalStates: ['dn', 'skip'],
    skipPolicy: 'propagate',
  })

  const linearDag: DagDef = {
    nodes: [autoNode('A'), autoNode('B'), autoNode('C')],
    edges: [{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }],
  }

  // ─── validateDag ───

  describe('validateDag', () => {
    it('合法 DAG 校验通过', () => {
      expect(validateDag(linearDag)).toHaveLength(0)
    })

    it('edge 引用不存在的节点', () => {
      const bad: DagDef = {
        nodes: [autoNode('A')],
        edges: [{ from: 'A', to: 'X' }],
      }
      const errors = validateDag(bad)
      expect(errors.length).toBeGreaterThan(0)
      expect(errors.some(e => e.includes('X'))).toBe(true)
    })

    it('自环检测', () => {
      const selfLoop: DagDef = {
        nodes: [autoNode('A')],
        edges: [{ from: 'A', to: 'A' }],
      }
      const errors = validateDag(selfLoop)
      expect(errors.some(e => e.includes('self') || e.includes('自环') || e.includes('A'))).toBe(true)
    })

    it('环检测', () => {
      const cycle: DagDef = {
        nodes: [autoNode('A'), autoNode('B'), autoNode('C')],
        edges: [{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }, { from: 'C', to: 'A' }],
      }
      const errors = validateDag(cycle)
      expect(errors.some(e => e.includes('cycle') || e.includes('环'))).toBe(true)
    })

    it('空 DAG 合法', () => {
      expect(validateDag({ nodes: [], edges: [] })).toHaveLength(0)
    })
  })

  // ─── buildDepMap ───

  describe('buildDepMap', () => {
    it('线性 DAG 的依赖', () => {
      const deps = buildDepMap(linearDag)
      expect(deps['A']).toEqual([])
      expect(deps['B']).toEqual(['A'])
      expect(deps['C']).toEqual(['B'])
    })

    it('并行汇聚 DAG 的依赖', () => {
      const dag: DagDef = {
        nodes: [autoNode('A'), autoNode('B'), autoNode('C')],
        edges: [{ from: 'A', to: 'C' }, { from: 'B', to: 'C' }],
      }
      const deps = buildDepMap(dag)
      expect(deps['C']).toEqual(expect.arrayContaining(['A', 'B']))
    })
  })

  // ─── getSuccessors ───

  describe('getSuccessors', () => {
    it('返回后继节点', () => {
      expect(getSuccessors(linearDag, 'A')).toEqual(['B'])
      expect(getSuccessors(linearDag, 'C')).toEqual([])
    })
  })

  // ─── resolveReadyNodes ───

  describe('resolveReadyNodes', () => {
    it('初始状态下只有无依赖节点就绪', () => {
      const states: Record<string, string> = { A: 'wt', B: 'wt', C: 'wt' }
      expect(resolveReadyNodes(linearDag, states)).toEqual(['A'])
    })

    it('A 完成后 B 就绪', () => {
      const states: Record<string, string> = { A: 'dn', B: 'wt', C: 'wt' }
      expect(resolveReadyNodes(linearDag, states)).toEqual(['B'])
    })

    it('所有依赖完成 → 后续就绪', () => {
      const dag: DagDef = {
        nodes: [autoNode('A'), autoNode('B'), autoNode('C')],
        edges: [{ from: 'A', to: 'C' }, { from: 'B', to: 'C' }],
      }
      const states: Record<string, string> = { A: 'dn', B: 'dn', C: 'wt' }
      expect(resolveReadyNodes(dag, states)).toEqual(['C'])
    })

    it('部分依赖未完成 → 不就绪', () => {
      const dag: DagDef = {
        nodes: [autoNode('A'), autoNode('B'), autoNode('C')],
        edges: [{ from: 'A', to: 'C' }, { from: 'B', to: 'C' }],
      }
      const states: Record<string, string> = { A: 'dn', B: 'wt', C: 'wt' }
      expect(resolveReadyNodes(dag, states)).toEqual(['B'])
    })

    it('skip 也是终态 → 满足依赖', () => {
      const states: Record<string, string> = { A: 'skip', B: 'wt', C: 'wt' }
      expect(resolveReadyNodes(linearDag, states)).toEqual(['B'])
    })

    it('5 并行汇聚到 1 个后续', () => {
      const dag: DagDef = {
        nodes: [autoNode('P1'), autoNode('P2'), autoNode('P3'), autoNode('P4'), autoNode('P5'), autoNode('T')],
        edges: [
          { from: 'P1', to: 'T' }, { from: 'P2', to: 'T' },
          { from: 'P3', to: 'T' }, { from: 'P4', to: 'T' },
          { from: 'P5', to: 'T' },
        ],
      }
      const states: Record<string, string> = {
        P1: 'dn', P2: 'dn', P3: 'dn', P4: 'dn', P5: 'dn', T: 'wt',
      }
      expect(resolveReadyNodes(dag, states)).toEqual(['T'])
    })

    it('不同 finalStates 的节点', () => {
      const customNode: NodeDef = {
        nodeId: 'X',
        name: 'X',
        type: 'custom',
        initialState: 'idle',
        transitions: { idle: { go: 'done' } },
        finalStates: ['done'],
        skipPolicy: 'propagate',
      }
      const dag: DagDef = {
        nodes: [customNode, autoNode('Y')],
        edges: [{ from: 'X', to: 'Y' }],
      }
      // X 用自定义 finalState 'done'
      const states = { X: 'done', Y: 'wt' }
      expect(resolveReadyNodes(dag, states)).toEqual(['Y'])
    })
  })
})
