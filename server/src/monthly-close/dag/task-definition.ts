/**
 * 月结 DAG 定义（对齐 cc-doc 设计文档）
 *
 * 16 个节点，22 条边
 * 阶段①：记账与审核（Z10-Z16）
 * 阶段②：总账检查（Z17-Z25）
 */

import type { DagDef } from '../../workflow/types'

export const MONTHLY_CLOSE_DAG: DagDef = {
  nodes: [
    // 阶段① 记账与审核
    { nodeId: 'Z10', name: '记账凭证录入', taskType: 'manual-confirm' },
    { nodeId: 'Z11', name: '凭证审核', taskType: 'check-retry' },
    { nodeId: 'Z12', name: '费用计提', taskType: 'manual-confirm' },
    { nodeId: 'Z13', name: '折旧摊销', taskType: 'manual-confirm' },
    { nodeId: 'Z14', name: '自动结转损益', taskType: 'auto' },
    { nodeId: 'Z15', name: '自动汇兑损益', taskType: 'auto' },
    { nodeId: 'Z16', name: '期末调整', taskType: 'manual-confirm' },
    // 阶段② 总账检查
    { nodeId: 'Z17', name: '往来余额核对', taskType: 'check-retry' },
    { nodeId: 'Z18', name: '银行余额调节', taskType: 'check-retry' },
    { nodeId: 'Z19', name: '科目余额方向检查', taskType: 'auto' },
    { nodeId: 'Z20', name: '辅助核算检查', taskType: 'check-retry' },
    { nodeId: 'Z21', name: '凭证连续性检查', taskType: 'check-retry' },
    { nodeId: 'Z22', name: '损益结转检查', taskType: 'auto' },
    { nodeId: 'Z23', name: '期末余额合理性检查', taskType: 'check-retry' },
    { nodeId: 'Z24', name: '试算平衡检查', taskType: 'auto' },
    { nodeId: 'Z25', name: '科目封存检查', taskType: 'auto' },
  ],
  edges: [
    // 阶段①
    { from: 'Z10', to: 'Z11' },
    { from: 'Z11', to: 'Z12' },
    { from: 'Z12', to: 'Z13' },
    { from: 'Z13', to: 'Z14' },
    { from: 'Z13', to: 'Z15' },
    { from: 'Z14', to: 'Z16' },
    { from: 'Z15', to: 'Z16' },
    // 阶段② Group A（Z16 完成后并行）
    { from: 'Z16', to: 'Z17' },
    { from: 'Z16', to: 'Z18' },
    { from: 'Z16', to: 'Z19' },
    { from: 'Z16', to: 'Z20' },
    { from: 'Z16', to: 'Z21' },
    // Group A → Z22
    { from: 'Z17', to: 'Z22' },
    { from: 'Z18', to: 'Z22' },
    { from: 'Z19', to: 'Z22' },
    { from: 'Z20', to: 'Z22' },
    { from: 'Z21', to: 'Z22' },
    // Z22 → Z23
    { from: 'Z22', to: 'Z23' },
    // Z23 → Z24 + Z25
    { from: 'Z23', to: 'Z24' },
    { from: 'Z23', to: 'Z25' },
  ],
}

/** 各任务类型的选项文案 */
export const OPTION_LABELS: Record<string, { approve: string; skip: string; retry?: string }> = {
  'manual-confirm': { approve: '确认完成', skip: '强制跳过' },
  'check-retry': { approve: '同意', skip: '跳过', retry: '已修复请重试' },
}

/** 模拟公司数据 */
export const COMPANIES = [
  { code: 'C001', name: '杰瑞集团总部' },
  { code: 'C002', name: '杰瑞石油装备' },
  { code: 'C003', name: '杰瑞油气工程' },
  { code: 'C004', name: '杰瑞环保科技' },
]
