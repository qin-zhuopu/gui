/**
 * DagRunner 单元测试
 *
 * 测试目标：DagRunner 完整生命周期
 * - start/submit/getAvailableActions/isComplete/reset
 * - 并行汇聚、skip 传播、retry、error 处理
 */

import type { DagDef, NodeDef, NodeNotifyInfo, NodeContext, NodeResult } from '../types'

describe('DagRunner', () => {
  let DagRunner: typeof import('../dag-runner').DagRunner

  beforeAll(async () => {
    const mod = await import('../dag-runner')
    DagRunner = mod.DagRunner
  })

  // ─── helpers ───

  const autoNode = (id: string, name = id, skipPolicy: NodeDef['skipPolicy'] = 'propagate'): NodeDef => ({
    nodeId: id,
    name,
    type: 'auto',
    initialState: 'wt',
    transitions: { wt: { auto_complete: 'dn' } },
    finalStates: ['dn', 'skip'],
    skipPolicy,
  })

  const manualNode = (id: string, name = id, skipPolicy: NodeDef['skipPolicy'] = 'propagate'): NodeDef => ({
    nodeId: id,
    name,
    type: 'manual',
    initialState: 'wt',
    transitions: {
      wt: { auto_complete: 'dn', need_human: 'pending_human' },
      pending_human: { approve: 'dn', skip: 'skip', retry: 'wt' },
    },
    finalStates: ['dn', 'skip'],
    skipPolicy,
  })

  function createRunner(dag: DagDef, executor?: (ctx: NodeContext) => Promise<NodeResult>) {
    const notifies: NodeNotifyInfo[] = []
    const nodeDones: Array<{ nodeId: string; name: string; state: string }> = []
    const runner = new DagRunner({
      dag,
      taskId: 'test',
      executor: executor ?? (async (ctx) =>
        ctx.nodeDef.type === 'manual' ? { event: 'need_human' } : { event: 'auto_complete' }
      ),
      onNotify: (info) => notifies.push(structuredClone(info)),
      onNodeDone: (nodeId, name, state) => nodeDones.push({ nodeId, name, state }),
    })
    return { runner, notifies, nodeDones }
  }

  // ─── start ───

  it('start 后无依赖的 auto 节点自动完成', async () => {
    const dag: DagDef = {
      nodes: [autoNode('A')],
      edges: [],
    }
    const { runner, nodeDones } = createRunner(dag)
    await runner.start()
    expect(runner.getNode('A')?.state).toBe('dn')
    expect(nodeDones).toHaveLength(1)
    expect(nodeDones[0].nodeId).toBe('A')
  })

  it('start 后 manual 节点暂停等 submit', async () => {
    const dag: DagDef = {
      nodes: [manualNode('A')],
      edges: [],
    }
    const { runner, notifies } = createRunner(dag)
    await runner.start()
    expect(runner.getNode('A')?.state).toBe('pending_human')
    expect(notifies).toHaveLength(1)
    expect(notifies[0].nodeId).toBe('A')
  })

  // ─── submit ───

  it('submit(approve) 推进到后续节点', async () => {
    const dag: DagDef = {
      nodes: [manualNode('A'), autoNode('B')],
      edges: [{ from: 'A', to: 'B' }],
    }
    const { runner } = createRunner(dag)
    await runner.start()
    await runner.submit('A', 'approve')
    expect(runner.getNode('A')?.state).toBe('dn')
    expect(runner.getNode('B')?.state).toBe('dn')
  })

  it('submit(skip) 节点进入 skip', async () => {
    const dag: DagDef = {
      nodes: [manualNode('A')],
      edges: [],
    }
    const { runner } = createRunner(dag)
    await runner.start()
    await runner.submit('A', 'skip')
    expect(runner.getNode('A')?.state).toBe('skip')
  })

  it('submit(非法事件) → throw', async () => {
    const dag: DagDef = {
      nodes: [manualNode('A')],
      edges: [],
    }
    const { runner } = createRunner(dag)
    await runner.start()
    // A 处于 pending_human，不能 auto_complete
    await expect(runner.submit('A', 'auto_complete')).rejects.toThrow()
  })

  it('submit 未知节点 → throw', async () => {
    const dag: DagDef = { nodes: [autoNode('A')], edges: [] }
    const { runner } = createRunner(dag)
    await expect(runner.submit('X', 'approve')).rejects.toThrow()
  })

  // ─── 并行汇聚 ───

  it('并行汇聚只执行一次', async () => {
    const dag: DagDef = {
      nodes: [autoNode('A'), autoNode('B'), autoNode('C')],
      edges: [{ from: 'A', to: 'C' }, { from: 'B', to: 'C' }],
    }
    let cCount = 0
    const { runner } = createRunner(dag, async (ctx) => {
      if (ctx.nodeId === 'C') cCount++
      return { event: 'auto_complete' }
    })
    await runner.start()
    expect(cCount).toBe(1)
    expect(runner.getNode('C')?.state).toBe('dn')
  })

  it('菱形 DAG 完整链路', async () => {
    const dag: DagDef = {
      nodes: [autoNode('S'), autoNode('A'), autoNode('B'), autoNode('E')],
      edges: [
        { from: 'S', to: 'A' }, { from: 'S', to: 'B' },
        { from: 'A', to: 'E' }, { from: 'B', to: 'E' },
      ],
    }
    const { runner } = createRunner(dag)
    await runner.start()
    expect(runner.isComplete()).toBe(true)
  })

  // ─── skip 传播 ───

  it('skipPolicy=propagate: dep skip → 自身 auto skip', async () => {
    const dag: DagDef = {
      nodes: [manualNode('A'), autoNode('B')],
      edges: [{ from: 'A', to: 'B' }],
    }
    const { runner } = createRunner(dag)
    await runner.start()
    await runner.submit('A', 'skip')
    // A skip, B skipPolicy=propagate → B auto skip
    expect(runner.getNode('B')?.state).toBe('skip')
  })

  it('skipPolicy=proceed: dep skip → 自身照常执行', async () => {
    const dag: DagDef = {
      nodes: [manualNode('A'), autoNode('B', 'B', 'proceed')],
      edges: [{ from: 'A', to: 'B' }],
    }
    const { runner } = createRunner(dag)
    await runner.start()
    await runner.submit('A', 'skip')
    // A skip, B skipPolicy=proceed → B 照常执行
    expect(runner.getNode('B')?.state).toBe('dn')
  })

  it('skip 级联传播 A→B→C', async () => {
    const dag: DagDef = {
      nodes: [manualNode('A'), autoNode('B'), autoNode('C')],
      edges: [{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }],
    }
    const { runner } = createRunner(dag)
    await runner.start()
    await runner.submit('A', 'skip')
    expect(runner.getNode('A')?.state).toBe('skip')
    expect(runner.getNode('B')?.state).toBe('skip')
    expect(runner.getNode('C')?.state).toBe('skip')
  })

  // ─── retry ───

  it('retry 后节点重新执行', async () => {
    let execCount = 0
    const dag: DagDef = {
      nodes: [manualNode('A')],
      edges: [],
    }
    const { runner } = createRunner(dag, async () => {
      execCount++
      return { event: 'need_human' }
    })
    await runner.start()
    expect(execCount).toBe(1)

    await runner.submit('A', 'retry')
    expect(execCount).toBe(2)
    expect(runner.getNode('A')?.state).toBe('pending_human')

    await runner.submit('A', 'retry')
    expect(execCount).toBe(3)
  })

  // ─── getAvailableActions ───

  it('getAvailableActions 返回当前状态可用操作', async () => {
    const dag: DagDef = {
      nodes: [manualNode('A')],
      edges: [],
    }
    const { runner } = createRunner(dag)
    await runner.start()
    // pending_human → approve/skip/retry
    const actions = runner.getAvailableActions('A')
    expect(actions).toEqual(expect.arrayContaining([
      { event: 'approve', targetState: 'dn' },
      { event: 'skip', targetState: 'skip' },
      { event: 'retry', targetState: 'wt' },
    ]))
  })

  it('终态节点无可用操作', async () => {
    const dag: DagDef = { nodes: [autoNode('A')], edges: [] }
    const { runner } = createRunner(dag)
    await runner.start()
    expect(runner.getAvailableActions('A')).toEqual([])
  })

  it('未知节点返回空', () => {
    const dag: DagDef = { nodes: [autoNode('A')], edges: [] }
    const { runner } = createRunner(dag)
    expect(runner.getAvailableActions('X')).toEqual([])
  })

  // ─── isComplete / reset ───

  it('isComplete 所有终态 → true', async () => {
    const dag: DagDef = { nodes: [autoNode('A')], edges: [] }
    const { runner } = createRunner(dag)
    await runner.start()
    expect(runner.isComplete()).toBe(true)
  })

  it('reset 后所有节点回到 initialState', async () => {
    const dag: DagDef = { nodes: [autoNode('A')], edges: [] }
    const { runner } = createRunner(dag)
    await runner.start()
    expect(runner.getNode('A')?.state).toBe('dn')
    runner.reset()
    expect(runner.getNode('A')?.state).toBe('wt')
  })

  // ─── error handling ───

  it('executor throw → onNotify 收到错误信息', async () => {
    const dag: DagDef = { nodes: [autoNode('A')], edges: [] }
    const { runner, notifies } = createRunner(dag, async () => {
      throw new Error('something broke')
    })
    await runner.start()
    expect(notifies.length).toBeGreaterThan(0)
    expect(notifies[0].data.error).toContain('something broke')
  })

  // ─── getTask ───

  it('getTask 返回快照（不暴露内部状态）', async () => {
    const dag: DagDef = { nodes: [autoNode('A')], edges: [] }
    const { runner } = createRunner(dag)
    await runner.start()
    const task = runner.getTask()
    // 修改快照不影响内部
    task.nodes[0].state = 'hacked'
    expect(runner.getNode('A')?.state).toBe('dn')
  })

  // ─── 并行中一个 pending 不阻塞其他 ───

  it('并行节点中一个 pending_human 不阻塞其他并行节点', async () => {
    const dag: DagDef = {
      nodes: [autoNode('A'), manualNode('B'), autoNode('C')],
      edges: [{ from: 'A', to: 'C' }, { from: 'B', to: 'C' }],
    }
    const { runner } = createRunner(dag)
    await runner.start()
    expect(runner.getNode('A')?.state).toBe('dn')
    expect(runner.getNode('B')?.state).toBe('pending_human')
    expect(runner.getNode('C')?.state).toBe('wt')

    await runner.submit('B', 'approve')
    expect(runner.getNode('C')?.state).toBe('dn')
  })
})
