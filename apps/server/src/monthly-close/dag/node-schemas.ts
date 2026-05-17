/**
 * 月结节点数据结构定义
 *
 * 每个检查点有两部分数据结构：
 * 1. NodeData — 节点执行后产生的业务数据（展示在卡片数据区）
 * 2. DecisionForm — 用户需要输入的决策表单（展示在卡片决策区）
 *
 * 这些结构通过通用接口暴露，前端/测试可以获取到 schema 定义。
 */

// ─── 通用基础类型 ───

/** 决策选项 */
export interface DecisionOption {
  value: 'approve' | 'skip' | 'retry'
  label: string
  variant: 'primary' | 'default' | 'danger'
}

/** 决策表单定义 */
export interface DecisionForm {
  /** 可用的决策选项 */
  options: DecisionOption[]
  /** 是否包含备注输入框 */
  hasRemark: boolean
  /** 备注 placeholder */
  remarkPlaceholder: string
}

/** 节点 Schema（数据 + 表单） */
export interface NodeSchema {
  nodeId: string
  name: string
  taskType: string
  /** 节点数据区的字段定义 */
  dataFields: DataFieldDef[]
  /** 决策表单定义 */
  decisionForm: DecisionForm
}

/** 数据字段定义 */
export interface DataFieldDef {
  key: string
  label: string
  type: 'text' | 'number' | 'table' | 'list' | 'summary'
  description: string
}

// ─── 各节点的 Schema 定义 ───

export const NODE_SCHEMAS: Record<string, NodeSchema> = {
  Z10: {
    nodeId: 'Z10',
    name: '记账凭证录入',
    taskType: 'manual-confirm',
    dataFields: [
      { key: 'voucherCount', label: '本期凭证数', type: 'number', description: '本期已录入凭证张数' },
      { key: 'totalAmount', label: '金额合计', type: 'number', description: '本期凭证金额合计' },
      { key: 'checkpoints', label: '检查要点', type: 'list', description: '需要确认的检查项' },
    ],
    decisionForm: {
      options: [
        { value: 'approve', label: '确认完成', variant: 'primary' },
        { value: 'skip', label: '强制跳过', variant: 'danger' },
      ],
      hasRemark: true,
      remarkPlaceholder: '备注（选填）',
    },
  },

  Z11: {
    nodeId: 'Z11',
    name: '凭证审核',
    taskType: 'check-retry',
    dataFields: [
      { key: 'errorCount', label: '异常凭证数', type: 'number', description: '审核发现的异常凭证数量' },
      { key: 'errors', label: '异常明细', type: 'table', description: '异常凭证列表（凭证号/问题/金额）' },
      { key: 'suggestion', label: 'AI 建议', type: 'text', description: '处理建议' },
      { key: 'retryCount', label: '重试次数', type: 'number', description: '已重试次数' },
    ],
    decisionForm: {
      options: [
        { value: 'approve', label: '同意', variant: 'primary' },
        { value: 'retry', label: '已修复请重试', variant: 'default' },
        { value: 'skip', label: '跳过', variant: 'danger' },
      ],
      hasRemark: true,
      remarkPlaceholder: '跳过原因 / 修复说明',
    },
  },

  Z12: {
    nodeId: 'Z12',
    name: '费用计提',
    taskType: 'manual-confirm',
    dataFields: [
      { key: 'items', label: '计提明细', type: 'table', description: '各科目计提金额和状态' },
      { key: 'totalAmount', label: '合计金额', type: 'number', description: '本月计提总额' },
    ],
    decisionForm: {
      options: [
        { value: 'approve', label: '确认完成', variant: 'primary' },
        { value: 'skip', label: '强制跳过', variant: 'danger' },
      ],
      hasRemark: true,
      remarkPlaceholder: '备注（选填）',
    },
  },

  Z13: {
    nodeId: 'Z13',
    name: '折旧摊销',
    taskType: 'manual-confirm',
    dataFields: [
      { key: 'depreciation', label: '固定资产折旧', type: 'number', description: '本月固定资产折旧金额' },
      { key: 'amortization', label: '无形资产摊销', type: 'number', description: '本月无形资产摊销金额' },
      { key: 'voucherIds', label: '凭证号', type: 'text', description: '系统生成的凭证编号' },
    ],
    decisionForm: {
      options: [
        { value: 'approve', label: '确认完成', variant: 'primary' },
        { value: 'skip', label: '强制跳过', variant: 'danger' },
      ],
      hasRemark: true,
      remarkPlaceholder: '备注（选填）',
    },
  },

  Z16: {
    nodeId: 'Z16',
    name: '期末调整',
    taskType: 'manual-confirm',
    dataFields: [
      { key: 'completedItems', label: '已完成项', type: 'list', description: '系统已自动完成的调整项' },
      { key: 'pendingCheck', label: '待确认事项', type: 'text', description: '需要人工确认的事项提示' },
    ],
    decisionForm: {
      options: [
        { value: 'approve', label: '确认完成', variant: 'primary' },
        { value: 'skip', label: '强制跳过', variant: 'danger' },
      ],
      hasRemark: true,
      remarkPlaceholder: '如有调整事项请说明',
    },
  },
}

// ─── 各节点的 Mock 数据 ───

export interface Z10Data {
  voucherCount: number
  totalAmount: number
  checkpoints: string[]
}

export interface Z11Data {
  errorCount: number
  errors: Array<{ voucherId: string; problem: string; amount: string }>
  suggestion: string
  retryCount: number
}

export interface Z12Data {
  items: Array<{ subject: string; amount: number; status: string }>
  totalAmount: number
}

export interface Z13Data {
  depreciation: number
  amortization: number
  voucherIds: string[]
}

export interface Z16Data {
  completedItems: Array<{ name: string; amount: number }>
  pendingCheck: string
}

/** 获取节点的 mock 数据 */
export function getMockNodeData(nodeId: string, retryCount = 0): Record<string, unknown> {
  switch (nodeId) {
    case 'Z10': return getMockZ10() as unknown as Record<string, unknown>
    case 'Z11': return (retryCount > 0 ? getMockZ11Retry(retryCount) : getMockZ11()) as unknown as Record<string, unknown>
    case 'Z12': return getMockZ12() as unknown as Record<string, unknown>
    case 'Z13': return getMockZ13() as unknown as Record<string, unknown>
    case 'Z16': return getMockZ16() as unknown as Record<string, unknown>
    default: return {}
  }
}

function getMockZ10(): Z10Data {
  return {
    voucherCount: 156,
    totalAmount: 12450000,
    checkpoints: [
      '凭证日期是否在本期（2026年4月）',
      '借贷金额是否平衡',
      '科目使用是否正确',
      '附件是否齐全',
    ],
  }
}

function getMockZ11(): Z11Data {
  return {
    errorCount: 3,
    errors: [
      { voucherId: '#1042', problem: '借贷不平', amount: '差额 ¥0.01' },
      { voucherId: '#1078', problem: '缺少附件', amount: '—' },
      { voucherId: '#1103', problem: '科目使用错误', amount: '¥12,500.00' },
    ],
    suggestion: '#1042 差额¥0.01通常为尾差；#1078 请补充附件；#1103 金额较大建议调整后重试',
    retryCount: 0,
  }
}

function getMockZ11Retry(retryCount: number): Z11Data {
  return {
    errorCount: 1,
    errors: [
      { voucherId: '#1042', problem: '借贷仍不平', amount: '差额 ¥0.01' },
    ],
    suggestion: '如短期无法定位原因，建议「跳过」后续手动追溯，避免阻塞月结进度',
    retryCount,
  }
}

function getMockZ12(): Z12Data {
  return {
    items: [
      { subject: '工资及社保', amount: 580000, status: '已计提' },
      { subject: '公积金', amount: 96000, status: '已计提' },
      { subject: '银行利息', amount: 12500, status: '已计提' },
      { subject: '办公租金', amount: 45000, status: '已计提' },
    ],
    totalAmount: 733500,
  }
}

function getMockZ13(): Z13Data {
  return {
    depreciation: 125000,
    amortization: 38000,
    voucherIds: ['GL-C001-04-DEP-001', 'GL-C001-04-AMT-001'],
  }
}

function getMockZ16(): Z16Data {
  return {
    completedItems: [
      { name: '损益结转', amount: 2150000 },
      { name: '汇兑损益', amount: -8520 },
    ],
    pendingCheck: '请确认是否有其他需要手工调整的事项（如资产减值、坏账准备等）',
  }
}
