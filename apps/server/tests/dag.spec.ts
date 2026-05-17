/**
 * DAG 工作流引擎 + 月结服务 集成测试
 *
 * 使用新的 @gui/dag-engine API
 */

import { transition, validateDag, resolveReadyNodes, DagRunner } from '@gui/dag-engine'
import type { DagDef, NodeDef, NodeContext } from '@gui/dag-engine'
import { MONTHLY_CLOSE_DAG, OPTION_LABELS, COMPANIES } from '../src/monthly-close/dag/task-definition'
import { dagService } from '../src/monthly-close/dag/dag-service'
import { eventBus } from '../src/monthly-close/dag/event-bus'

// ─── 月结流程转换表（复用 task-definition 的逻辑） ───

const MC_TRANSITIONS: Record<string, Record<string, string>> = {
  wt: { auto_complete: 'dn', need_human: 'pending_human' },
  pending_human: { approve: 'dn', skip: 'skip', retry: 'wt' },
}

// ─── 状态机 ───

describe('状态机', () => {
  it('wt → dn (auto_complete)', () => {
    expect(transition(MC_TRANSITIONS, 'wt', 'auto_complete')).toBe('dn')
  })

  it('wt → pending_human (need_human)', () => {
    expect(transition(MC_TRANSITIONS, 'wt', 'need_human')).toBe('pending_human')
  })

  it('pending_human → dn (approve)', () => {
    expect(transition(MC_TRANSITIONS, 'pending_human', 'approve')).toBe('dn')
  })

  it('pending_human → skip (skip)', () => {
    expect(transition(MC_TRANSITIONS, 'pending_human', 'skip')).toBe('skip')
  })

  it('pending_human → wt (retry)', () => {
    expect(transition(MC_TRANSITIONS, 'pending_human', 'retry')).toBe('wt')
  })

  it('dn 不可转换', () => {
    expect(() => transition(MC_TRANSITIONS, 'dn', 'approve')).toThrow()
  })

  it('skip 不可转换', () => {
    expect(() => transition(MC_TRANSITIONS, 'skip', 'retry')).toThrow()
  })
})

// ─── DAG 引擎 ───

describe('DAG 引擎', () => {
  it('月结 DAG 校验通过', () => {
    const errors = validateDag(MONTHLY_CLOSE_DAG)
    expect(errors).toHaveLength(0)
  })

  it('初始状态下 Z10 是唯一就绪节点', () => {
    const states: Record<string, string> = {}
    MONTHLY_CLOSE_DAG.nodes.forEach(n => { states[n.nodeId] = 'wt' })
    const ready = resolveReadyNodes(MONTHLY_CLOSE_DAG, states)
    expect(ready).toEqual(['Z10'])
  })

  it('Z10 完成后 Z11 就绪', () => {
    const states: Record<string, string> = {}
    MONTHLY_CLOSE_DAG.nodes.forEach(n => { states[n.nodeId] = 'wt' })
    states['Z10'] = 'dn'
    const ready = resolveReadyNodes(MONTHLY_CLOSE_DAG, states)
    expect(ready).toEqual(['Z11'])
  })

  it('Z16 完成后 Group A 5 个节点并行就绪', () => {
    const states: Record<string, string> = {}
    MONTHLY_CLOSE_DAG.nodes.forEach(n => { states[n.nodeId] = 'wt' })
    ;['Z10', 'Z11', 'Z12', 'Z13', 'Z14', 'Z15', 'Z16'].forEach(id => { states[id] = 'dn' })
    const ready = resolveReadyNodes(MONTHLY_CLOSE_DAG, states)
    expect(ready.sort()).toEqual(['Z17', 'Z18', 'Z19', 'Z20', 'Z21'])
  })

  it('skip 也满足依赖', () => {
    const states: Record<string, string> = {}
    MONTHLY_CLOSE_DAG.nodes.forEach(n => { states[n.nodeId] = 'wt' })
    states['Z10'] = 'skip'
    const ready = resolveReadyNodes(MONTHLY_CLOSE_DAG, states)
    expect(ready).toEqual(['Z11'])
  })
})

// ─── DagRunner ───

describe('DagRunner', () => {
  let notifies: any[]
  let nodeDones: any[]

  function createTestRunner() {
    notifies = []
    nodeDones = []
    return new DagRunner({
      dag: MONTHLY_CLOSE_DAG,
      taskId: 'test-task',
      executor: async (ctx: NodeContext) => {
        const taskType = ctx.nodeDef.type
        if (taskType === 'manual-confirm' || taskType === 'check-retry') {
          return { event: 'need_human' }
        }
        return { event: 'auto_complete' }
      },
      onNotify: (n) => notifies.push(n),
      onNodeDone: (nodeId, name, state) => nodeDones.push({ nodeId, name, state }),
    })
  }

  it('start 后 Z10 进入 pending_human', async () => {
    const runner = createTestRunner()
    await runner.start()
    const node = runner.getNode('Z10')
    expect(node?.state).toBe('pending_human')
    expect(notifies).toHaveLength(1)
    expect(notifies[0].nodeId).toBe('Z10')
  })

  it('approve Z10 后 Z11 进入 pending_human', async () => {
    const runner = createTestRunner()
    await runner.start()
    await runner.submit('Z10', 'approve')
    const z11 = runner.getNode('Z11')
    expect(z11?.state).toBe('pending_human')
    expect(notifies.length).toBeGreaterThanOrEqual(2)
  })

  it('skip Z10 后 Z11 也能推进', async () => {
    const runner = createTestRunner()
    await runner.start()
    await runner.submit('Z10', 'skip')
    // skip Z10, skipPolicy=propagate → Z11 auto-skip... wait
    // Actually Z11 also has skipPolicy=propagate, so Z11 should auto-skip
    // But Z11 depends on Z10 which is now 'skip', and Z11 is still at 'wt'
    // With skipPolicy=propagate, Z11 should auto-skip
    const z11 = runner.getNode('Z11')
    expect(z11?.state).toBe('skip')
  })

  it('非法 submit 抛错', async () => {
    const runner = createTestRunner()
    await runner.start()
    await expect(runner.submit('Z11', 'approve')).rejects.toThrow()
  })

  it('reset 后所有节点回到 wt', async () => {
    const runner = createTestRunner()
    await runner.start()
    runner.reset()
    const task = runner.getTask()
    expect(task.nodes.every(n => n.state === 'wt')).toBe(true)
  })

  // ─── 并行汇聚场景 ───

  const autoNodeDef = (id: string, name = id): NodeDef => ({
    nodeId: id, name, type: 'auto', initialState: 'wt',
    transitions: { wt: { auto_complete: 'dn' } },
    finalStates: ['dn', 'skip'], skipPolicy: 'propagate',
  })

  const manualNodeDef = (id: string, name = id): NodeDef => ({
    nodeId: id, name, type: 'manual', initialState: 'wt',
    transitions: {
      wt: { auto_complete: 'dn', need_human: 'pending_human' },
      pending_human: { approve: 'dn', skip: 'skip' },
    },
    finalStates: ['dn', 'skip'], skipPolicy: 'propagate',
  })

  it('并行完成后汇聚节点只执行一次', async () => {
    const parallelDag: DagDef = {
      nodes: [autoNodeDef('A'), autoNodeDef('B'), autoNodeDef('C')],
      edges: [{ from: 'A', to: 'C' }, { from: 'B', to: 'C' }],
    }

    let cExecuteCount = 0
    const runner = new DagRunner({
      dag: parallelDag,
      taskId: 'parallel-test',
      executor: async (ctx) => {
        if (ctx.nodeId === 'C') cExecuteCount++
        return { event: 'auto_complete' }
      },
      onNotify: () => {},
      onNodeDone: () => {},
    })

    await runner.start()
    expect(cExecuteCount).toBe(1)
    expect(runner.getNode('C')?.state).toBe('dn')
  })

  it('5 个并行节点汇聚到 1 个后续节点，后续只执行一次', async () => {
    const fiveToOneDag: DagDef = {
      nodes: [
        autoNodeDef('P1'), autoNodeDef('P2'), autoNodeDef('P3'),
        autoNodeDef('P4'), autoNodeDef('P5'), autoNodeDef('T', 'Target'),
      ],
      edges: [
        { from: 'P1', to: 'T' }, { from: 'P2', to: 'T' },
        { from: 'P3', to: 'T' }, { from: 'P4', to: 'T' },
        { from: 'P5', to: 'T' },
      ],
    }

    let targetCount = 0
    const runner = new DagRunner({
      dag: fiveToOneDag,
      taskId: 'five-to-one',
      executor: async (ctx) => {
        if (ctx.nodeId === 'T') targetCount++
        return { event: 'auto_complete' }
      },
      onNotify: () => {},
      onNodeDone: () => {},
    })

    await runner.start()
    expect(targetCount).toBe(1)
    expect(runner.getNode('T')?.state).toBe('dn')
  })

  it('并行节点中一个 pending_human 不阻塞其他并行节点', async () => {
    const mixedDag: DagDef = {
      nodes: [autoNodeDef('A'), manualNodeDef('B'), autoNodeDef('C')],
      edges: [{ from: 'A', to: 'C' }, { from: 'B', to: 'C' }],
    }

    const runner = new DagRunner({
      dag: mixedDag,
      taskId: 'mixed-test',
      executor: async (ctx) => {
        if (ctx.nodeDef.type === 'manual') return { event: 'need_human' }
        return { event: 'auto_complete' }
      },
      onNotify: () => {},
      onNodeDone: () => {},
    })

    await runner.start()
    expect(runner.getNode('A')?.state).toBe('dn')
    expect(runner.getNode('B')?.state).toBe('pending_human')
    expect(runner.getNode('C')?.state).toBe('wt')

    await runner.submit('B', 'approve')
    expect(runner.getNode('C')?.state).toBe('dn')
  })

  it('并行分叉再汇聚的完整链路（菱形 DAG）', async () => {
    const diamondDag: DagDef = {
      nodes: [autoNodeDef('S', 'Start'), autoNodeDef('A'), autoNodeDef('B'), autoNodeDef('E', 'End')],
      edges: [
        { from: 'S', to: 'A' }, { from: 'S', to: 'B' },
        { from: 'A', to: 'E' }, { from: 'B', to: 'E' },
      ],
    }

    let endCount = 0
    const runner = new DagRunner({
      dag: diamondDag,
      taskId: 'diamond-test',
      executor: async (ctx) => {
        if (ctx.nodeId === 'E') endCount++
        return { event: 'auto_complete' }
      },
      onNotify: () => {},
      onNodeDone: () => {},
    })

    await runner.start()
    expect(endCount).toBe(1)
    expect(runner.isComplete()).toBe(true)
  })

  it('完整月结 DAG 从头跑到尾不报错', async () => {
    const runner = new DagRunner({
      dag: MONTHLY_CLOSE_DAG,
      taskId: 'full-run',
      executor: async (ctx) => {
        const taskType = ctx.nodeDef.type
        if (taskType === 'manual-confirm' || taskType === 'check-retry') {
          return { event: 'need_human' }
        }
        return { event: 'auto_complete' }
      },
      onNotify: () => {},
      onNodeDone: () => {},
    })

    await runner.start()
    expect(runner.getNode('Z10')?.state).toBe('pending_human')

    // approve 所有进入 pending_human 的节点
    const manualIds = ['Z10', 'Z11', 'Z12', 'Z13', 'Z16', 'Z17', 'Z18', 'Z20', 'Z21', 'Z23']
    for (const nodeId of manualIds) {
      await runner.submit(nodeId, 'approve')
    }

    expect(runner.isComplete()).toBe(true)
    const task = runner.getTask()
    expect(task.nodes.every(n => n.state === 'dn')).toBe(true)
  })

  it('retry 后节点重新执行且不重复', async () => {
    let z11Count = 0
    const runner = new DagRunner({
      dag: MONTHLY_CLOSE_DAG,
      taskId: 'retry-test',
      executor: async (ctx) => {
        if (ctx.nodeId === 'Z11') {
          z11Count++
          return { event: 'need_human', data: { attempt: z11Count } }
        }
        const taskType = ctx.nodeDef.type
        if (taskType === 'manual-confirm' || taskType === 'check-retry') {
          return { event: 'need_human' }
        }
        return { event: 'auto_complete' }
      },
      onNotify: () => {},
      onNodeDone: () => {},
    })

    await runner.start()
    await runner.submit('Z10', 'approve')
    expect(z11Count).toBe(1)
    expect(runner.getNode('Z11')?.state).toBe('pending_human')

    await runner.submit('Z11', 'retry')
    expect(z11Count).toBe(2)
    expect(runner.getNode('Z11')?.state).toBe('pending_human')

    await runner.submit('Z11', 'retry')
    expect(z11Count).toBe(3)
  })
})

afterAll(() => {
  eventBus.stopHeartbeat()
})

// ─── DagService ───

describe('DagService', () => {
  beforeEach(() => {
    eventBus.reset()
  })

  it('init 创建 4 家公司任务', () => {
    const summaries = dagService.init()
    expect(summaries).toHaveLength(4)
    expect(summaries[0].companyCode).toBe('C001')
    expect(summaries[0].nodeCount).toBe(16)
  })

  it('start 后收到 notify', async () => {
    dagService.init()
    const result = await dagService.start('C001')
    expect(result.ok).toBe(true)
  })

  it('listTodos 返回正确数据', () => {
    dagService.init()
    const todos = dagService.listTodos()
    expect(todos).toHaveLength(4)
  })

  it('getTask 返回任务详情', () => {
    dagService.init()
    const task = dagService.getTask('C001')
    expect(task).not.toBeNull()
    expect(task!.nodes).toHaveLength(16)
  })

  it('reset 重新初始化', () => {
    dagService.init()
    const summaries = dagService.reset()
    expect(summaries).toHaveLength(4)
  })
})
