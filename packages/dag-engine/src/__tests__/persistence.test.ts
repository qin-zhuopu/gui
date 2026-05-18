/**
 * DagPersistence 持久化层测试
 *
 * 覆盖：saveTask/loadTask/saveNode/deleteTask、事务回滚、
 * DagRunner 集成、进程恢复
 */

import type { DagDef, NodeDef, NodeContext, NodeResult, NodeNotifyInfo } from '../types'
import { DagRunner } from '../dag-runner'
import { createMemoryPersistence } from '../persistence'

describe('DagPersistence', () => {
  // ─── helpers ───

  const autoNode = (id: string): NodeDef => ({
    nodeId: id,
    name: id,
    type: 'auto',
    initialState: 'wt',
    transitions: { wt: { auto_complete: 'dn' } },
    finalStates: ['dn', 'skip'],
    skipPolicy: 'propagate',
  })

  const manualNode = (id: string): NodeDef => ({
    nodeId: id,
    name: id,
    type: 'manual',
    initialState: 'wt',
    transitions: {
      wt: { auto_complete: 'dn', need_human: 'pending_human' },
      pending_human: { approve: 'dn', skip: 'skip', retry: 'wt' },
    },
    finalStates: ['dn', 'skip'],
    skipPolicy: 'propagate',
  })

  function makeTask(overrides?: { taskId?: string }) {
    return {
      taskId: overrides?.taskId ?? 't1',
      nodes: [
        { nodeId: 'A', name: 'A', type: 'auto', state: 'wt', dependencies: [], data: {}, nodeDef: autoNode('A') },
        { nodeId: 'B', name: 'B', type: 'auto', state: 'dn', dependencies: ['A'], data: { x: 1 }, nodeDef: autoNode('B') },
      ],
      data: { foo: 'bar' },
      createdAt: '2026-01-01T00:00:00.000Z',
    }
  }

  // ─── 基础 CRUD ───

  it('saveTask + loadTask 往返一致', async () => {
    const p = await createMemoryPersistence()
    const task = makeTask()
    p.saveTask(task)

    const loaded = p.loadTask('t1')
    expect(loaded).not.toBeNull()
    expect(loaded!.taskId).toBe('t1')
    expect(loaded!.createdAt).toBe('2026-01-01T00:00:00.000Z')
    expect(loaded!.nodes).toHaveLength(2)
    expect(loaded!.nodes[0].nodeId).toBe('A')
    expect(loaded!.nodes[0].state).toBe('wt')
    expect(loaded!.nodes[1].state).toBe('dn')
    expect(loaded!.nodes[1].data).toEqual({ x: 1 })
  })

  it('loadTask 不存在返回 null', async () => {
    const p = await createMemoryPersistence()
    expect(p.loadTask('nope')).toBeNull()
  })

  it('saveNode 更新单个节点状态', async () => {
    const p = await createMemoryPersistence()
    const task = makeTask()
    p.saveTask(task)

    const node = { ...task.nodes[0], state: 'dn' }
    p.saveNode('t1', node)

    const loaded = p.loadTask('t1')
    expect(loaded!.nodes[0].state).toBe('dn')
  })

  it('saveTask 覆盖更新', async () => {
    const p = await createMemoryPersistence()
    const task = makeTask()
    p.saveTask(task)

    const updated = makeTask()
    updated.nodes[0].state = 'dn'
    updated.nodes[1].state = 'skip'
    p.saveTask(updated)

    const loaded = p.loadTask('t1')
    expect(loaded!.nodes[0].state).toBe('dn')
    expect(loaded!.nodes[1].state).toBe('skip')
  })

  it('deleteTask 后 loadTask 返回 null', async () => {
    const p = await createMemoryPersistence()
    p.saveTask(makeTask())
    p.deleteTask('t1')
    expect(p.loadTask('t1')).toBeNull()
  })

  it('listTaskIds 返回所有 task_id', async () => {
    const p = await createMemoryPersistence()
    p.saveTask(makeTask({ taskId: 't1' }))
    p.saveTask(makeTask({ taskId: 't2' }))
    expect(p.listTaskIds().sort()).toEqual(['t1', 't2'])
  })

  // ─── DagRunner + persistence 集成 ───

  it('DagRunner start 后状态被持久化', async () => {
    const p = await createMemoryPersistence()
    const dag: DagDef = {
      nodes: [manualNode('A')],
      edges: [],
    }
    const runner = new DagRunner({
      dag,
      taskId: 'tp1',
      executor: async () => ({ event: 'need_human' }),
      onNotify: () => {},
      persistence: p,
    })

    await runner.start()

    const loaded = p.loadTask('tp1')
    expect(loaded).not.toBeNull()
    expect(loaded!.nodes[0].state).toBe('pending_human')
  })

  it('DagRunner submit 后状态被持久化', async () => {
    const p = await createMemoryPersistence()
    const dag: DagDef = {
      nodes: [manualNode('A'), autoNode('B')],
      edges: [{ from: 'A', to: 'B' }],
    }
    const runner = new DagRunner({
      dag,
      taskId: 'tp2',
      executor: async (ctx) =>
        ctx.nodeDef.type === 'manual' ? { event: 'need_human' } : { event: 'auto_complete' },
      onNotify: () => {},
      persistence: p,
    })

    await runner.start()
    await runner.submit('A', 'approve')

    const loaded = p.loadTask('tp2')
    expect(loaded!.nodes.find(n => n.nodeId === 'A')!.state).toBe('dn')
    expect(loaded!.nodes.find(n => n.nodeId === 'B')!.state).toBe('dn')
  })

  it('DagRunner reset 后持久化状态重置', async () => {
    const p = await createMemoryPersistence()
    const dag: DagDef = { nodes: [autoNode('A')], edges: [] }
    const runner = new DagRunner({
      dag, taskId: 'tp3',
      executor: async () => ({ event: 'auto_complete' }),
      onNotify: () => {},
      persistence: p,
    })

    await runner.start()
    expect(runner.getNode('A')?.state).toBe('dn')

    runner.reset()
    const loaded = p.loadTask('tp3')
    expect(loaded!.nodes[0].state).toBe('wt')
  })

  // ─── 进程恢复 ───

  it('DagRunner.restore 从 DB 恢复并继续操作', async () => {
    const p = await createMemoryPersistence()
    const dag: DagDef = {
      nodes: [manualNode('A'), autoNode('B')],
      edges: [{ from: 'A', to: 'B' }],
    }
    const taskId = 'restore-test'

    // 第一次运行：start → A 到 pending_human
    const runner1 = new DagRunner({
      dag, taskId,
      executor: async (ctx) =>
        ctx.nodeDef.type === 'manual' ? { event: 'need_human' } : { event: 'auto_complete' },
      onNotify: () => {},
      persistence: p,
    })
    await runner1.start()
    expect(runner1.getNode('A')?.state).toBe('pending_human')

    // 模拟进程重启：从 DB 恢复
    const runner2 = DagRunner.restore(dag, taskId, p, {
      executor: async (ctx) =>
        ctx.nodeDef.type === 'manual' ? { event: 'need_human' } : { event: 'auto_complete' },
      onNotify: () => {},
    })
    expect(runner2).not.toBeNull()
    expect(runner2!.getNode('A')?.state).toBe('pending_human')
    expect(runner2!.getNode('B')?.state).toBe('wt')

    // 继续操作
    await runner2!.submit('A', 'approve')
    expect(runner2!.getNode('A')?.state).toBe('dn')
    expect(runner2!.getNode('B')?.state).toBe('dn')
    expect(runner2!.isComplete()).toBe(true)
  })

  it('DagRunner.restore 不存在的 task 返回 null', async () => {
    const p = await createMemoryPersistence()
    const dag: DagDef = { nodes: [autoNode('A')], edges: [] }
    const result = DagRunner.restore(dag, 'no-exist', p, {
      executor: async () => ({ event: 'auto_complete' }),
      onNotify: () => {},
    })
    expect(result).toBeNull()
  })

  // ─── skip 传播 + 持久化 ───

  it('skip 级联传播被持久化', async () => {
    const p = await createMemoryPersistence()
    const dag: DagDef = {
      nodes: [manualNode('A'), autoNode('B'), autoNode('C')],
      edges: [{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }],
    }
    const runner = new DagRunner({
      dag, taskId: 'skip-persist',
      executor: async (ctx) =>
        ctx.nodeDef.type === 'manual' ? { event: 'need_human' } : { event: 'auto_complete' },
      onNotify: () => {},
      persistence: p,
    })

    await runner.start()
    await runner.submit('A', 'skip')

    const loaded = p.loadTask('skip-persist')
    expect(loaded!.nodes.find(n => n.nodeId === 'A')!.state).toBe('skip')
    expect(loaded!.nodes.find(n => n.nodeId === 'B')!.state).toBe('skip')
    expect(loaded!.nodes.find(n => n.nodeId === 'C')!.state).toBe('skip')
  })
})
