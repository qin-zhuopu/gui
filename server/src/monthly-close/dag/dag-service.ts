/**
 * DAG 驱动的月结服务
 *
 * 职责：
 * - 管理所有公司的 DagRunner 实例
 * - 处理 init/start/submit/reset 等操作
 * - 通过 eventBus 推送通知到前端 SSE 长连接
 */

import { DagRunner } from '../../workflow/dag-runner'
import type { NodeNotify, NodeState, MainTask } from '../../workflow/types'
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
  /** companyCode → DagRunner */
  private runners: Map<string, DagRunner> = new Map()
  /** 跟踪 Z11 的重试次数 */
  private retryCounts: Map<string, number> = new Map()

  /** 初始化所有公司的月结任务 */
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

  /** 启动某公司的月结流程 */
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

  /** 提交决策 */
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
      await runner.submit(nodeId, decision, remark)

      // 检查是否全部完成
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

  /** 获取待办列表 */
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

  /** 获取某公司的任务详情 */
  getTask(companyCode: string): MainTask | null {
    const runner = this.runners.get(companyCode)
    if (!runner) return null
    return runner.getTask()
  }

  /** 重置所有任务 */
  reset(): CompanyTaskSummary[] {
    return this.init()
  }

  /** 创建 DagRunner 实例 */
  private createRunner(taskId: string, companyCode: string): DagRunner {
    const retryKey = (nodeId: string) => `${companyCode}:${nodeId}`

    return new DagRunner({
      dag: MONTHLY_CLOSE_DAG,
      taskId,
      optionLabels: OPTION_LABELS,

      executor: async (nodeId, taskType) => {
        // check-retry 类型：Z11 首次用 mockExecutor，retry 后用 mockRetryExecutor
        if (taskType === 'check-retry' && nodeId === 'Z11') {
          const key = retryKey(nodeId)
          const count = this.retryCounts.get(key) || 0
          if (count === 0) {
            // 首次执行：返回完整异常列表
            const result = await mockExecutor(nodeId, taskType)
            if (result.event === 'need_human') {
              this.retryCounts.set(key, 1)
            }
            return result
          } else {
            // retry 后：返回剩余异常
            const result = await mockRetryExecutor(nodeId, taskType, count)
            if (result.event === 'need_human') {
              this.retryCounts.set(key, count + 1)
            }
            return result
          }
        }
        return mockExecutor(nodeId, taskType)
      },

      onNotify: (notify: NodeNotify) => {
        eventBus.broadcast('notify', { ...notify, companyCode })
      },

      onNodeDone: (nodeId: string, name: string, state: NodeState) => {
        eventBus.broadcast('node_done', { companyCode, nodeId, name, state })
      },
    })
  }
}

/** 全局单例 */
export const dagService = new DagService()
