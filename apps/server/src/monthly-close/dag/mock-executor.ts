/**
 * Mock 节点执行器
 *
 * 链路：
 *   node-schemas.ts（数据结构定义 + mock 数据）
 *     → widget-builder.ts（数据 → HTML）
 *       → mock-executor.ts（组装 NodeResult）
 *         → dag-runner（执行）
 *           → chat-renderer（嵌入决策卡片）
 */

import type { NodeResult, NodeContext } from '@gui/dag-engine'
import { getMockNodeData, NODE_SCHEMAS } from './node-schemas'
import { buildWidgetHtml } from './widget-builder'

const EXEC_DELAY = 300

function delay(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms))
}

export async function mockExecutor(ctx: NodeContext): Promise<NodeResult> {
  await delay(EXEC_DELAY)
  const { nodeId } = ctx
  const taskType = ctx.nodeDef.type

  if (taskType === 'auto') {
    return { event: 'auto_complete', data: { completedAt: new Date().toISOString() } }
  }

  if (taskType === 'manual-confirm') {
    const mockData = getMockNodeData(nodeId)
    const widgetHtml = buildWidgetHtml(nodeId, mockData)
    const schema = NODE_SCHEMAS[nodeId]
    return {
      event: 'need_human',
      data: {
        ...mockData,
        instruction: schema?.dataFields.find(f => f.key === 'checkpoints')
          ? undefined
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
        event: 'need_human',
        data: { ...mockData, error: '凭证审核发现异常', widgetHtml },
      }
    }
    return { event: 'auto_complete', data: { completedAt: new Date().toISOString() } }
  }

  return { event: 'auto_complete' }
}

export async function mockRetryExecutor(ctx: NodeContext, retryCount: number): Promise<NodeResult> {
  await delay(EXEC_DELAY)
  const { nodeId } = ctx

  if (nodeId === 'Z11' && retryCount < 2) {
    const mockData = getMockNodeData(nodeId, retryCount + 1)
    const widgetHtml = buildWidgetHtml(nodeId, mockData)
    return {
      event: 'need_human',
      data: { ...mockData, error: `凭证 #1042 借贷仍不平（第 ${retryCount + 1} 次重试）`, widgetHtml },
    }
  }

  return { event: 'auto_complete', data: { completedAt: new Date().toISOString() } }
}
