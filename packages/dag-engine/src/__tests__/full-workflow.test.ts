/**
 * 完整月结工作流测试
 *
 * 用 16 节点 NodeDef 定义模拟完整月结流程
 */

import type { DagDef, NodeDef, NodeContext } from '../types'

describe('full monthly-close workflow', () => {
  let DagRunner: typeof import('../dag-runner').DagRunner

  beforeAll(async () => {
    const mod = await import('../dag-runner')
    DagRunner = mod.DagRunner
  })

  // ─── 月结 NodeDef ───

  const manualConfirm = (id: string, name: string): NodeDef => ({
    nodeId: id, name, type: 'manual-confirm',
    initialState: 'wt',
    transitions: {
      wt: { auto_complete: 'dn', need_human: 'pending_human' },
      pending_human: { approve: 'dn', skip: 'skip' },
    },
    finalStates: ['dn', 'skip'],
    skipPolicy: 'propagate',
  })

  const checkRetry = (id: string, name: string): NodeDef => ({
    nodeId: id, name, type: 'check-retry',
    initialState: 'wt',
    transitions: {
      wt: { auto_complete: 'dn', need_human: 'pending_human' },
      pending_human: { approve: 'dn', skip: 'skip', retry: 'wt' },
    },
    finalStates: ['dn', 'skip'],
    skipPolicy: 'propagate',
  })

  const auto = (id: string, name: string): NodeDef => ({
    nodeId: id, name, type: 'auto',
    initialState: 'wt',
    transitions: { wt: { auto_complete: 'dn' } },
    finalStates: ['dn', 'skip'],
    skipPolicy: 'propagate',
  })

  const MONTHLY_CLOSE_DAG: DagDef = {
    nodes: [
      manualConfirm('Z10', '记账凭证录入'),
      checkRetry('Z11', '凭证审核'),
      manualConfirm('Z12', '费用计提'),
      manualConfirm('Z13', '折旧摊销'),
      auto('Z14', '自动结转损益'),
      auto('Z15', '自动汇兑损益'),
      manualConfirm('Z16', '期末调整'),
      checkRetry('Z17', '往来余额核对'),
      checkRetry('Z18', '银行余额调节'),
      auto('Z19', '科目余额方向检查'),
      checkRetry('Z20', '辅助核算检查'),
      checkRetry('Z21', '凭证连续性检查'),
      auto('Z22', '损益结转检查'),
      checkRetry('Z23', '期末余额合理性检查'),
      auto('Z24', '试算平衡检查'),
      auto('Z25', '科目封存检查'),
    ],
    edges: [
      { from: 'Z10', to: 'Z11' },
      { from: 'Z11', to: 'Z12' },
      { from: 'Z12', to: 'Z13' },
      { from: 'Z13', to: 'Z14' },
      { from: 'Z13', to: 'Z15' },
      { from: 'Z14', to: 'Z16' },
      { from: 'Z15', to: 'Z16' },
      { from: 'Z16', to: 'Z17' },
      { from: 'Z16', to: 'Z18' },
      { from: 'Z16', to: 'Z19' },
      { from: 'Z16', to: 'Z20' },
      { from: 'Z16', to: 'Z21' },
      { from: 'Z17', to: 'Z22' },
      { from: 'Z18', to: 'Z22' },
      { from: 'Z19', to: 'Z22' },
      { from: 'Z20', to: 'Z22' },
      { from: 'Z21', to: 'Z22' },
      { from: 'Z22', to: 'Z23' },
      { from: 'Z23', to: 'Z24' },
      { from: 'Z23', to: 'Z25' },
    ],
  }

  it('DAG 校验通过', async () => {
    const { validateDag } = await import('../dag-engine')
    expect(validateDag(MONTHLY_CLOSE_DAG)).toHaveLength(0)
  })

  it('完整月结 DAG 从头跑到尾', async () => {
    const runner = new DagRunner({
      dag: MONTHLY_CLOSE_DAG,
      taskId: 'full-run',
      executor: async (ctx: NodeContext) => {
        if (ctx.nodeDef.type === 'manual-confirm' || ctx.nodeDef.type === 'check-retry') {
          return { event: 'need_human' }
        }
        return { event: 'auto_complete' }
      },
      onNotify: () => {},
      onNodeDone: () => {},
    })

    await runner.start()
    expect(runner.getNode('Z10')?.state).toBe('pending_human')

    // approve 所有进入 pending_human 的节点（按依赖顺序）
    const manualIds = ['Z10', 'Z11', 'Z12', 'Z13', 'Z16', 'Z17', 'Z18', 'Z20', 'Z21', 'Z23']
    for (const id of manualIds) {
      await runner.submit(id, 'approve')
    }

    expect(runner.isComplete()).toBe(true)
    const task = runner.getTask()
    expect(task.nodes.every(n => n.state === 'dn')).toBe(true)
  })

  it('skip Z10 后所有后续节点级联 skip', async () => {
    const runner = new DagRunner({
      dag: MONTHLY_CLOSE_DAG,
      taskId: 'skip-cascade',
      executor: async (ctx: NodeContext) => {
        if (ctx.nodeDef.type === 'manual-confirm' || ctx.nodeDef.type === 'check-retry') {
          return { event: 'need_human' }
        }
        return { event: 'auto_complete' }
      },
      onNotify: () => {},
      onNodeDone: () => {},
    })

    await runner.start()
    await runner.submit('Z10', 'skip')

    // 所有节点应该都 skip（skipPolicy=propagate 级联）
    expect(runner.isComplete()).toBe(true)
    const task = runner.getTask()
    expect(task.nodes.every(n => n.state === 'skip')).toBe(true)
  })
})
