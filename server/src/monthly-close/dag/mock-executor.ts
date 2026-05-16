/**
 * Mock 节点执行器
 *
 * 根据 node-schemas.ts 定义的数据结构生成 mock 数据，
 * 再通过 widget-builder.ts 将数据渲染为 HTML。
 *
 * 链路：
 *   node-schemas.ts（数据结构定义 + mock 数据）
 *     → widget-builder.ts（数据 → HTML）
 *       → mock-executor.ts（组装 NodeResult）
 *         → dag-runner（执行）
 *           → chat-renderer（嵌入决策卡片）
 */

import type { NodeResult } from '../../workflow/dag-runner'
import type { TransitionEvent } from '../../workflow/types'
import { getMockNodeData, NODE_SCHEMAS } from './node-schemas'
import { buildWidgetHtml } from './widget-builder'

const EXEC_DELAY = 300

function delay(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms))
}

export async function mockExecutor(nodeId: string, taskType: string): Promise<NodeResult> {
  await delay(EXEC_DELAY)

  if (taskType === 'auto') {
    return { nodeId, event: 'auto_complete' as TransitionEvent, data: { completedAt: new Date().toISOString() } }
  }

  if (taskType === 'manual-confirm') {
    const mockData = getMockNodeData(nodeId)
    const widgetHtml = buildWidgetHtml(nodeId, mockData)
    const schema = NODE_SCHEMAS[nodeId]
    return {
      nodeId,
      event: 'need_human' as TransitionEvent,
      data: {
        ...mockData,
        instruction: schema?.dataFields.find(f => f.key === 'checkpoints')
          ? undefined  // Z10 用 widgetHtml 展示，不需要 instruction
          : `请确认 ${schema?.name || nodeId}`,
        widgetHtml,
      },
    }
  }

  if (taskType === 'check-retry') {
    if (nodeId === 'Z11') {
      const mockData = getMockNodeData(nodeId, 0)
      const widgetHtml = buildWidgetHtml(nodeId, mockData)
      return {
        nodeId,
        event: 'need_human' as TransitionEvent,
        data: { ...mockData, error: '凭证审核发现异常', widgetHtml },
      }
    }
    return { nodeId, event: 'auto_complete' as TransitionEvent, data: { completedAt: new Date().toISOString() } }
  }

  return { nodeId, event: 'auto_complete' as TransitionEvent }
}

export async function mockRetryExecutor(nodeId: string, taskType: string, retryCount: number): Promise<NodeResult> {
  await delay(EXEC_DELAY)

  if (nodeId === 'Z11' && retryCount < 2) {
    const mockData = getMockNodeData(nodeId, retryCount + 1)
    const widgetHtml = buildWidgetHtml(nodeId, mockData)
    return {
      nodeId,
      event: 'need_human' as TransitionEvent,
      data: { ...mockData, error: `凭证 #1042 借贷仍不平（第 ${retryCount + 1} 次重试）`, widgetHtml },
    }
  }

  return { nodeId, event: 'auto_complete' as TransitionEvent, data: { completedAt: new Date().toISOString() } }
}
