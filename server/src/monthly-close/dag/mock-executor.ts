/**
 * Mock 节点执行器
 *
 * 模拟各节点的执行结果。每个节点返回的 data 结构不同，
 * chat-renderer 根据 data 动态渲染决策卡片。
 *
 * data 中的 widgetHtml 字段：预渲染的 HTML 片段，直接嵌入卡片数据区。
 * 这是"根据当前节点数据结构动态渲染"的 mock 实现。
 * 真实场景中由后端业务逻辑根据实际数据生成。
 */

import type { NodeResult } from '../../workflow/dag-runner'
import type { TransitionEvent } from '../../workflow/types'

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
    return { nodeId, event: 'need_human' as TransitionEvent, data: getManualConfirmData(nodeId) }
  }

  if (taskType === 'check-retry') {
    if (nodeId === 'Z11') {
      return { nodeId, event: 'need_human' as TransitionEvent, data: getZ11ErrorData(0) }
    }
    return { nodeId, event: 'auto_complete' as TransitionEvent, data: { completedAt: new Date().toISOString() } }
  }

  return { nodeId, event: 'auto_complete' as TransitionEvent }
}

export async function mockRetryExecutor(nodeId: string, taskType: string, retryCount: number): Promise<NodeResult> {
  await delay(EXEC_DELAY)

  if (nodeId === 'Z11' && retryCount < 2) {
    return { nodeId, event: 'need_human' as TransitionEvent, data: getZ11RetryData(retryCount) }
  }

  return { nodeId, event: 'auto_complete' as TransitionEvent, data: { completedAt: new Date().toISOString() } }
}

// ─── 各节点的 mock 数据（含预渲染 widgetHtml） ───

function getManualConfirmData(nodeId: string): Record<string, unknown> {
  const configs: Record<string, { title: string; instruction: string; widgetHtml: string }> = {
    Z10: {
      title: '记账凭证录入',
      instruction: '请确认本月所有记账凭证是否已录入完毕',
      widgetHtml: `
        <div style="font-size:11px;color:#555;line-height:1.8">
          <div style="font-weight:600;margin-bottom:6px">检查要点：</div>
          <div style="display:grid;grid-template-columns:auto 1fr;gap:4px 8px">
            <span>📅</span><span>凭证日期是否在本期（2026年4月）</span>
            <span>⚖️</span><span>借贷金额是否平衡</span>
            <span>📋</span><span>科目使用是否正确</span>
            <span>📎</span><span>附件是否齐全</span>
          </div>
          <div style="margin-top:8px;padding:6px 8px;background:#f0f7ff;border-radius:4px;font-size:10px;color:#1565c0">
            💡 本期已录入凭证 <b>156</b> 张，金额合计 <b>¥12,450,000.00</b>
          </div>
        </div>`,
    },
    Z12: {
      title: '费用计提',
      instruction: '请确认本月各项费用是否已计提完毕',
      widgetHtml: `
        <div style="font-size:11px;color:#555">
          <div style="font-weight:600;margin-bottom:6px">本月计提明细：</div>
          <table style="width:100%;border-collapse:collapse;font-size:10px">
            <tr style="background:#f8f9fa"><th style="padding:4px 6px;text-align:left;border:1px solid #e8e8e8">科目</th><th style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">金额</th><th style="padding:4px 6px;text-align:center;border:1px solid #e8e8e8">状态</th></tr>
            <tr><td style="padding:4px 6px;border:1px solid #e8e8e8">工资及社保</td><td style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">¥580,000</td><td style="padding:4px 6px;text-align:center;border:1px solid #e8e8e8;color:#2e7d32">✓ 已计提</td></tr>
            <tr><td style="padding:4px 6px;border:1px solid #e8e8e8">公积金</td><td style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">¥96,000</td><td style="padding:4px 6px;text-align:center;border:1px solid #e8e8e8;color:#2e7d32">✓ 已计提</td></tr>
            <tr><td style="padding:4px 6px;border:1px solid #e8e8e8">银行利息</td><td style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">¥12,500</td><td style="padding:4px 6px;text-align:center;border:1px solid #e8e8e8;color:#2e7d32">✓ 已计提</td></tr>
            <tr><td style="padding:4px 6px;border:1px solid #e8e8e8">办公租金</td><td style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">¥45,000</td><td style="padding:4px 6px;text-align:center;border:1px solid #e8e8e8;color:#2e7d32">✓ 已计提</td></tr>
          </table>
          <div style="margin-top:6px;font-size:10px;color:#888">合计：¥733,500</div>
        </div>`,
    },
    Z13: {
      title: '折旧摊销',
      instruction: '系统已自动生成折旧和摊销凭证，请检查金额是否正确',
      widgetHtml: `
        <div style="font-size:11px;color:#555">
          <div style="font-weight:600;margin-bottom:6px">本月折旧摊销：</div>
          <div style="display:flex;gap:12px;margin-bottom:8px">
            <div style="flex:1;padding:8px;background:#f8f9fa;border-radius:4px;text-align:center">
              <div style="font-size:16px;font-weight:700;color:#e8600a">¥125,000</div>
              <div style="font-size:9px;color:#888;margin-top:2px">固定资产折旧</div>
            </div>
            <div style="flex:1;padding:8px;background:#f8f9fa;border-radius:4px;text-align:center">
              <div style="font-size:16px;font-weight:700;color:#1565c0">¥38,000</div>
              <div style="font-size:9px;color:#888;margin-top:2px">无形资产摊销</div>
            </div>
          </div>
          <div style="font-size:10px;color:#888">凭证号：GL-C001-04-DEP-001 / GL-C001-04-AMT-001</div>
        </div>`,
    },
    Z16: {
      title: '期末调整',
      instruction: '损益结转和汇兑损益已由系统自动完成，请确认是否有其他调整事项',
      widgetHtml: `
        <div style="font-size:11px;color:#555">
          <div style="font-weight:600;margin-bottom:6px">系统已完成：</div>
          <div style="display:grid;grid-template-columns:auto 1fr auto;gap:4px 8px;margin-bottom:8px">
            <span style="color:#2e7d32">✓</span><span>损益结转</span><span style="color:#888;font-size:10px">¥2,150,000</span>
            <span style="color:#2e7d32">✓</span><span>汇兑损益</span><span style="color:#888;font-size:10px">¥-8,520</span>
          </div>
          <div style="padding:6px 8px;background:#fff8e1;border-radius:4px;font-size:10px;color:#f57f17">
            ⚠️ 请确认是否有其他需要手工调整的事项（如资产减值、坏账准备等）
          </div>
        </div>`,
    },
  }

  const cfg = configs[nodeId] || { title: nodeId, instruction: '请确认并完成此步骤。', widgetHtml: '' }
  return {
    instruction: cfg.instruction,
    widgetHtml: cfg.widgetHtml,
  }
}

function getZ11ErrorData(retryCount: number): Record<string, unknown> {
  return {
    error: '凭证审核发现异常',
    retryCount,
    widgetHtml: `
      <div style="font-size:11px">
        <div style="font-weight:600;color:#c62828;margin-bottom:6px">⚠️ 发现 3 张凭证异常：</div>
        <table style="width:100%;border-collapse:collapse;font-size:10px">
          <tr style="background:#f8f9fa"><th style="padding:4px 6px;text-align:left;border:1px solid #e8e8e8">凭证号</th><th style="padding:4px 6px;text-align:left;border:1px solid #e8e8e8">问题</th><th style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">金额</th></tr>
          <tr style="background:#fce4ec"><td style="padding:4px 6px;border:1px solid #e8e8e8">#1042</td><td style="padding:4px 6px;border:1px solid #e8e8e8;color:#c62828">借贷不平</td><td style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">差额 ¥0.01</td></tr>
          <tr style="background:#fce4ec"><td style="padding:4px 6px;border:1px solid #e8e8e8">#1078</td><td style="padding:4px 6px;border:1px solid #e8e8e8;color:#c62828">缺少附件</td><td style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">—</td></tr>
          <tr style="background:#fce4ec"><td style="padding:4px 6px;border:1px solid #e8e8e8">#1103</td><td style="padding:4px 6px;border:1px solid #e8e8e8;color:#c62828">科目使用错误</td><td style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">¥12,500.00</td></tr>
        </table>
        <div style="margin-top:6px;padding:6px 8px;background:#e3f2fd;border-radius:4px;font-size:10px;color:#1565c0">
          💡 建议：#1042 差额¥0.01通常为尾差；#1078 请补充附件；#1103 金额较大建议调整后重试
        </div>
      </div>`,
  }
}

function getZ11RetryData(retryCount: number): Record<string, unknown> {
  return {
    error: `凭证 #1042 借贷仍不平（第 ${retryCount + 1} 次重试）`,
    retryCount: retryCount + 1,
    widgetHtml: `
      <div style="font-size:11px">
        <div style="font-weight:600;color:#c62828;margin-bottom:6px">⚠️ 重试后仍有异常（第 ${retryCount + 1} 次）：</div>
        <table style="width:100%;border-collapse:collapse;font-size:10px">
          <tr style="background:#f8f9fa"><th style="padding:4px 6px;text-align:left;border:1px solid #e8e8e8">凭证号</th><th style="padding:4px 6px;text-align:left;border:1px solid #e8e8e8">问题</th><th style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">金额</th></tr>
          <tr style="background:#fce4ec"><td style="padding:4px 6px;border:1px solid #e8e8e8">#1042</td><td style="padding:4px 6px;border:1px solid #e8e8e8;color:#c62828">借贷仍不平</td><td style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">差额 ¥0.01</td></tr>
        </table>
        <div style="margin-top:6px;padding:6px 8px;background:#fff8e1;border-radius:4px;font-size:10px;color:#f57f17">
          ⚠️ 如短期无法定位原因，建议「跳过」后续手动追溯，避免阻塞月结进度
        </div>
      </div>`,
  }
}
