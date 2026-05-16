/**
 * DAG 工作流引擎 + 月结服务 集成测试
 */

import { transition } from '../src/workflow/state-machine'
import { validateDag, resolveReadyNodes, buildDepMap } from '../src/workflow/dag-engine'
import { DagRunner } from '../src/workflow/dag-runner'
import { MONTHLY_CLOSE_DAG, OPTION_LABELS, COMPANIES } from '../src/monthly-close/dag/task-definition'
import { mockExecutor } from '../src/monthly-close/dag/mock-executor'
import { dagService } from '../src/monthly-close/dag/dag-service'
import { eventBus } from '../src/monthly-close/dag/event-bus'

describe('状态机', () => {
  it('wt → dn (auto_complete)', () => {
    expect(transition('wt', 'auto_complete')).toBe('dn')
  })

  it('wt → pending_human (need_human)', () => {
    expect(transition('wt', 'need_human')).toBe('pending_human')
  })

  it('pending_human → dn (approve)', () => {
    expect(transition('pending_human', 'approve')).toBe('dn')
  })

  it('pending_human → skip (skip)', () => {
    expect(transition('pending_human', 'skip')).toBe('skip')
  })

  it('pending_human → wt (retry)', () => {
    expect(transition('pending_human', 'retry')).toBe('wt')
  })

  it('dn 不可转换', () => {
    expect(() => transition('dn', 'approve')).toThrow()
  })

  it('skip 不可转换', () => {
    expect(() => transition('skip', 'retry')).toThrow()
  })
})

describe('DAG 引擎', () => {
  it('月结 DAG 校验通过', () => {
    const errors = validateDag(MONTHLY_CLOSE_DAG)
    expect(errors).toHaveLength(0)
  })

  it('初始状态下 Z10 是唯一就绪节点', () => {
    const states: Record<string, any> = {}
    MONTHLY_CLOSE_DAG.nodes.forEach(n => { states[n.nodeId] = 'wt' })
    const ready = resolveReadyNodes(MONTHLY_CLOSE_DAG, states)
    expect(ready).toEqual(['Z10'])
  })

  it('Z10 完成后 Z11 就绪', () => {
    const states: Record<string, any> = {}
    MONTHLY_CLOSE_DAG.nodes.forEach(n => { states[n.nodeId] = 'wt' })
    states['Z10'] = 'dn'
    const ready = resolveReadyNodes(MONTHLY_CLOSE_DAG, states)
    expect(ready).toEqual(['Z11'])
  })

  it('Z16 完成后 Group A 5 个节点并行就绪', () => {
    const states: Record<string, any> = {}
    MONTHLY_CLOSE_DAG.nodes.forEach(n => { states[n.nodeId] = 'wt' })
    // 阶段① 全部完成
    ;['Z10', 'Z11', 'Z12', 'Z13', 'Z14', 'Z15', 'Z16'].forEach(id => { states[id] = 'dn' })
    const ready = resolveReadyNodes(MONTHLY_CLOSE_DAG, states)
    expect(ready.sort()).toEqual(['Z17', 'Z18', 'Z19', 'Z20', 'Z21'])
  })

  it('skip 也满足依赖', () => {
    const states: Record<string, any> = {}
    MONTHLY_CLOSE_DAG.nodes.forEach(n => { states[n.nodeId] = 'wt' })
    states['Z10'] = 'skip'
    const ready = resolveReadyNodes(MONTHLY_CLOSE_DAG, states)
    expect(ready).toEqual(['Z11'])
  })
})

describe('DagRunner', () => {
  let notifies: any[]
  let nodeDones: any[]

  function createTestRunner() {
    notifies = []
    nodeDones = []
    return new DagRunner({
      dag: MONTHLY_CLOSE_DAG,
      taskId: 'test-task',
      executor: mockExecutor,
      onNotify: (n) => notifies.push(n),
      onNodeDone: (nodeId, name, state) => nodeDones.push({ nodeId, name, state }),
      optionLabels: OPTION_LABELS,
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

  it('approve Z10 后 Z11 进入 pending_human（异常）', async () => {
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
    const z11 = runner.getNode('Z11')
    expect(z11?.state).toBe('pending_human')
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

  // ─── 并行汇聚场景（变量控制法） ───

  it('Z14+Z15 并行完成后 Z16 只执行一次', async () => {
    // 构造一个精简 DAG：A→C, B→C（两个并行节点汇聚到一个）
    const parallelDag = {
      nodes: [
        { nodeId: 'A', name: 'A', taskType: 'auto' },
        { nodeId: 'B', name: 'B', taskType: 'auto' },
        { nodeId: 'C', name: 'C', taskType: 'auto' },
      ],
      edges: [
        { from: 'A', to: 'C' },
        { from: 'B', to: 'C' },
      ],
    }

    let cExecuteCount = 0
    const runner = new DagRunner({
      dag: parallelDag,
      taskId: 'parallel-test',
      executor: async (nodeId) => {
        if (nodeId === 'C') cExecuteCount++
        return { nodeId, event: 'auto_complete' as any }
      },
      onNotify: () => {},
      onNodeDone: () => {},
      optionLabels: {},
    })

    await runner.start()

    // C 应该只被执行一次（不是两次）
    expect(cExecuteCount).toBe(1)
    expect(runner.getNode('C')?.state).toBe('dn')
  })

  it('5 个并行节点汇聚到 1 个后续节点，后续只执行一次', async () => {
    // 模拟 Group A → Z22 的场景
    const fiveToOneDag = {
      nodes: [
        { nodeId: 'P1', name: 'P1', taskType: 'auto' },
        { nodeId: 'P2', name: 'P2', taskType: 'auto' },
        { nodeId: 'P3', name: 'P3', taskType: 'auto' },
        { nodeId: 'P4', name: 'P4', taskType: 'auto' },
        { nodeId: 'P5', name: 'P5', taskType: 'auto' },
        { nodeId: 'T', name: 'Target', taskType: 'auto' },
      ],
      edges: [
        { from: 'P1', to: 'T' },
        { from: 'P2', to: 'T' },
        { from: 'P3', to: 'T' },
        { from: 'P4', to: 'T' },
        { from: 'P5', to: 'T' },
      ],
    }

    let targetCount = 0
    const runner = new DagRunner({
      dag: fiveToOneDag,
      taskId: 'five-to-one',
      executor: async (nodeId) => {
        if (nodeId === 'T') targetCount++
        return { nodeId, event: 'auto_complete' as any }
      },
      onNotify: () => {},
      onNodeDone: () => {},
      optionLabels: {},
    })

    await runner.start()

    expect(targetCount).toBe(1)
    expect(runner.getNode('T')?.state).toBe('dn')
  })

  it('并行节点中一个 pending_human 不阻塞其他并行节点', async () => {
    // A(auto) 和 B(manual) 并行，C 依赖 A+B
    const mixedDag = {
      nodes: [
        { nodeId: 'A', name: 'A', taskType: 'auto' },
        { nodeId: 'B', name: 'B', taskType: 'manual-confirm' },
        { nodeId: 'C', name: 'C', taskType: 'auto' },
      ],
      edges: [
        { from: 'A', to: 'C' },
        { from: 'B', to: 'C' },
      ],
    }

    const runner = new DagRunner({
      dag: mixedDag,
      taskId: 'mixed-test',
      executor: async (nodeId, taskType) => {
        if (taskType === 'manual-confirm') return { nodeId, event: 'need_human' as any }
        return { nodeId, event: 'auto_complete' as any }
      },
      onNotify: () => {},
      onNodeDone: () => {},
      optionLabels: { 'manual-confirm': { approve: '确认', skip: '跳过' } },
    })

    await runner.start()

    // A 完成，B 等待人工，C 不应该执行
    expect(runner.getNode('A')?.state).toBe('dn')
    expect(runner.getNode('B')?.state).toBe('pending_human')
    expect(runner.getNode('C')?.state).toBe('wt')

    // approve B 后 C 才执行
    await runner.submit('B', 'approve')
    expect(runner.getNode('C')?.state).toBe('dn')
  })

  it('并行分叉再汇聚的完整链路（菱形 DAG）', async () => {
    // S → A, S → B, A → E, B → E（菱形）
    const diamondDag = {
      nodes: [
        { nodeId: 'S', name: 'Start', taskType: 'auto' },
        { nodeId: 'A', name: 'A', taskType: 'auto' },
        { nodeId: 'B', name: 'B', taskType: 'auto' },
        { nodeId: 'E', name: 'End', taskType: 'auto' },
      ],
      edges: [
        { from: 'S', to: 'A' },
        { from: 'S', to: 'B' },
        { from: 'A', to: 'E' },
        { from: 'B', to: 'E' },
      ],
    }

    let endCount = 0
    const runner = new DagRunner({
      dag: diamondDag,
      taskId: 'diamond-test',
      executor: async (nodeId) => {
        if (nodeId === 'E') endCount++
        return { nodeId, event: 'auto_complete' as any }
      },
      onNotify: () => {},
      onNodeDone: () => {},
      optionLabels: {},
    })

    await runner.start()

    expect(endCount).toBe(1)
    expect(runner.isComplete()).toBe(true)
  })

  it('完整月结 DAG 从头跑到尾不报错', async () => {
    // 所有 manual-confirm 自动 approve，所有 check-retry 自动通过
    const runner = new DagRunner({
      dag: MONTHLY_CLOSE_DAG,
      taskId: 'full-run',
      executor: async (nodeId, taskType) => {
        if (taskType === 'manual-confirm') return { nodeId, event: 'need_human' as any }
        return { nodeId, event: 'auto_complete' as any }
      },
      onNotify: () => {},
      onNodeDone: () => {},
      optionLabels: OPTION_LABELS,
    })

    await runner.start()
    // Z10 pending
    expect(runner.getNode('Z10')?.state).toBe('pending_human')

    // 逐个 approve 所有 manual-confirm 节点
    const manualNodes = ['Z10', 'Z12', 'Z13', 'Z16']
    for (const nodeId of manualNodes) {
      await runner.submit(nodeId, 'approve')
    }

    // 所有节点应该完成
    expect(runner.isComplete()).toBe(true)
    const task = runner.getTask()
    expect(task.nodes.every(n => n.state === 'dn')).toBe(true)
  })

  it('retry 后节点重新执行且不重复', async () => {
    let z11Count = 0
    const runner = new DagRunner({
      dag: MONTHLY_CLOSE_DAG,
      taskId: 'retry-test',
      executor: async (nodeId, taskType) => {
        if (nodeId === 'Z11') {
          z11Count++
          return { nodeId, event: 'need_human' as any, data: { attempt: z11Count } }
        }
        if (taskType === 'manual-confirm') return { nodeId, event: 'need_human' as any }
        return { nodeId, event: 'auto_complete' as any }
      },
      onNotify: () => {},
      onNodeDone: () => {},
      optionLabels: OPTION_LABELS,
    })

    await runner.start()
    await runner.submit('Z10', 'approve')
    expect(z11Count).toBe(1)
    expect(runner.getNode('Z11')?.state).toBe('pending_human')

    // retry
    await runner.submit('Z11', 'retry')
    expect(z11Count).toBe(2)
    expect(runner.getNode('Z11')?.state).toBe('pending_human')

    // 再 retry
    await runner.submit('Z11', 'retry')
    expect(z11Count).toBe(3)
  })
})

afterAll(() => {
  eventBus.stopHeartbeat()
})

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
