/**
 * Mock 节点执行器
 *
 * 模拟各节点的执行结果：
 * - auto 类型：直接完成
 * - manual-confirm 类型：需要人工确认
 * - check-retry 类型：Z11 固定返回异常，其他自动通过
 */

import type { NodeResult } from '../../workflow/dag-runner'
import type { TransitionEvent } from '../../workflow/types'

/** 模拟执行延迟（ms） */
const EXEC_DELAY = 300

function delay(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms))
}

/**
 * Mock 执行器
 * - auto → auto_complete
 * - manual-confirm → need_human
 * - check-retry → Z11 固定异常(need_human)，其他 auto_complete
 */
export async function mockExecutor(nodeId: string, taskType: string): Promise<NodeResult> {
  await delay(EXEC_DELAY)

  if (taskType === 'auto') {
    return { nodeId, event: 'auto_complete' as TransitionEvent, data: { completedAt: new Date().toISOString() } }
  }

  if (taskType === 'manual-confirm') {
    return { nodeId, event: 'need_human' as TransitionEvent, data: { instruction: getInstruction(nodeId) } }
  }

  if (taskType === 'check-retry') {
    // Z11 固定返回异常
    if (nodeId === 'Z11') {
      return {
        nodeId,
        event: 'need_human' as TransitionEvent,
        data: {
          error: '发现 3 张凭证异常：#1042 借贷不平(差额 ¥0.01)、#1078 缺少附件、#1103 科目使用错误(¥12,500.00)',
          retryCount: 0,
        },
      }
    }
    // 其他 check-retry 节点自动通过
    return { nodeId, event: 'auto_complete' as TransitionEvent, data: { completedAt: new Date().toISOString() } }
  }

  return { nodeId, event: 'auto_complete' as TransitionEvent }
}

/**
 * Z11 重试执行器（模拟重试后仍异常）
 */
export async function mockRetryExecutor(nodeId: string, taskType: string, retryCount: number): Promise<NodeResult> {
  await delay(EXEC_DELAY)

  if (nodeId === 'Z11' && retryCount < 2) {
    return {
      nodeId,
      event: 'need_human' as TransitionEvent,
      data: {
        error: `凭证 #1042 借贷仍不平（第 ${retryCount + 1} 次重试）`,
        retryCount: retryCount + 1,
      },
    }
  }

  return { nodeId, event: 'auto_complete' as TransitionEvent, data: { completedAt: new Date().toISOString() } }
}

/** 各节点的操作指引 */
function getInstruction(nodeId: string): string {
  const instructions: Record<string, string> = {
    Z10: '请确认本月所有记账凭证是否已录入完毕。重点检查：凭证日期是否在本期、借贷金额是否平衡、科目使用是否正确。',
    Z12: '请确认本月各项费用是否已计提完毕，重点关注：工资及社保、公积金、银行利息、租金等。',
    Z13: '系统已自动生成折旧和摊销凭证，请检查本月固定资产折旧和无形资产摊销金额是否正确。',
    Z16: '损益结转和汇兑损益已由系统自动完成。请确认是否有其他需要手工调整的事项。',
  }
  return instructions[nodeId] || '请确认并完成此步骤。'
}
