/**
 * DAG 驱动的月结服务
 *
 * 职责：
 * - 管理所有公司的 DagRunner 实例
 * - 处理 init/start/submit/reset 等操作
 * - 通过 eventBus 推送通知到前端 SSE 长连接
 */

import { DagRunner } from '@gui/dag-engine'
import type { NodeNotifyInfo, MainTask, NodeContext, NodeResult } from '@gui/dag-engine'
import { MONTHLY_CLOSE_DAG, OPTION_LABELS, COMPANIES } from './task-definition'
import { mockExecutor, mockRetryExecutor } from './mock-executor'
import { eventBus } from './event-bus'

/** 公司任务摘要 */
export interface CompanyTaskSummary {
  companyCode: string
  companyName: string
  taskId: string
  nodeCount: number
  pendingHumanNodes: string[]
  completedNodes: number
  skippedNodes: number
}

class DagService {
  private runners: Map<string, DagRunner> = new Map()
  private retryCounts: Map<string, number> = new Map()

  init(): CompanyTaskSummary[] {
    this.runners.clear()
    this.retryCounts.clear()

    const summaries: CompanyTaskSummary[] = []

    for (const company of COMPANIES) {
      const taskId = `mc-${company.code}-${Date.now()}`
      const runner = this.createRunner(taskId, company.code)
      this.runners.set(company.code, runner)

      summaries.push({
        companyCode: company.code,
        companyName: company.name,
        taskId,
        nodeCount: MONTHLY_CLOSE_DAG.nodes.length,
        pendingHumanNodes: [],
        completedNodes: 0,
        skippedNodes: 0,
      })
    }

    eventBus.broadcast('task_reset', { companies: summaries })
    return summaries
  }

  async start(companyCode: string): Promise<{ ok: boolean; error?: string }> {
    const runner = this.runners.get(companyCode)
    if (!runner) {
      return { ok: false, error: `公司 ${companyCode} 未初始化` }
    }

    eventBus.broadcast('task_started', {
      companyCode,
      companyName: COMPANIES.find(c => c.code === companyCode)?.name,
    })

    await runner.start()
    return { ok: true }
  }

  async submit(
    companyCode: string,
    nodeId: string,
    decision: 'approve' | 'skip' | 'retry',
    remark = '',
  ): Promise<{ ok: boolean; error?: string }> {
    const runner = this.runners.get(companyCode)
    if (!runner) {
      return { ok: false, error: `公司 ${companyCode} 未初始化` }
    }

    try {
      await runner.submit(nodeId, decision, { remark, decidedAt: new Date().toISOString() })

      if (runner.isComplete()) {
        const task = runner.getTask()
        const skipped = task.nodes.filter(n => n.state === 'skip').length
        eventBus.broadcast('task_complete', {
          companyCode,
          companyName: COMPANIES.find(c => c.code === companyCode)?.name,
          nodeCount: task.nodes.length,
          skippedCount: skipped,
        })
      }

      return { ok: true }
    } catch (err) {
      return { ok: false, error: String(err) }
    }
  }

  listTodos(): CompanyTaskSummary[] {
    return COMPANIES.map(company => {
      const runner = this.runners.get(company.code)
      if (!runner) {
        return {
          companyCode: company.code,
          companyName: company.name,
          taskId: '',
          nodeCount: MONTHLY_CLOSE_DAG.nodes.length,
          pendingHumanNodes: [],
          completedNodes: 0,
          skippedNodes: 0,
        }
      }
      const task = runner.getTask()
      return {
        companyCode: company.code,
        companyName: company.name,
        taskId: task.taskId,
        nodeCount: task.nodes.length,
        pendingHumanNodes: task.nodes.filter(n => n.state === 'pending_human').map(n => n.nodeId),
        completedNodes: task.nodes.filter(n => n.state === 'dn').length,
        skippedNodes: task.nodes.filter(n => n.state === 'skip').length,
      }
    })
  }

  getTask(companyCode: string): MainTask | null {
    const runner = this.runners.get(companyCode)
    if (!runner) return null
    return runner.getTask()
  }

  reset(): CompanyTaskSummary[] {
    return this.init()
  }

  private createRunner(taskId: string, companyCode: string): DagRunner {
    const retryKey = (nodeId: string) => `${companyCode}:${nodeId}`

    return new DagRunner({
      dag: MONTHLY_CLOSE_DAG,
      taskId,

      executor: async (ctx: NodeContext): Promise<NodeResult> => {
        const { nodeId } = ctx
        const taskType = ctx.nodeDef.type

        if (taskType === 'check-retry' && nodeId === 'Z11') {
          const key = retryKey(nodeId)
          const count = this.retryCounts.get(key) || 0
          if (count === 0) {
            const result = await mockExecutor(ctx)
            if (result.event === 'need_human') {
              this.retryCounts.set(key, 1)
            }
            return result
          } else {
            const result = await mockRetryExecutor(ctx, count)
            if (result.event === 'need_human') {
              this.retryCounts.set(key, count + 1)
            }
            return result
          }
        }
        return mockExecutor(ctx)
      },

      onNotify: (info: NodeNotifyInfo) => {
        const taskType = info.nodeDef.type
        const labels = OPTION_LABELS[taskType] ?? { approve: '确认', skip: '跳过' }
        const options: Record<string, { label: string }> = {
          approve: { label: labels.approve },
          skip: { label: labels.skip },
        }
        if (labels.retry) options.retry = { label: labels.retry }

        eventBus.broadcast('notify', {
          taskId: info.taskId,
          nodeId: info.nodeId,
          nodeName: info.nodeName,
          state: info.state,
          taskType,
          companyCode,
          options,
          data: info.data,
        })
      },

      onNodeDone: (nodeId: string, name: string, state: string) => {
        eventBus.broadcast('node_done', { companyCode, nodeId, name, state })
      },
    })
  }
}

export const dagService = new DagService()
