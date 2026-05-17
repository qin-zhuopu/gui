/**
 * 月结任务 DAG 定义
 *
 * 定义所有任务的元数据、执行顺序、依赖关系。
 * 这是纯数据，不包含任何运行时逻辑。
 */

/** 任务执行类型 */
export type TaskType = 'manual' | 'auto' | 'check'

/** 任务阶段 */
export type Phase = 1 | 2

/** 单个任务定义 */
export interface TaskNode {
  id: string
  name: string
  phase: Phase
  type: TaskType
  /** 前置任务 ID（全部完成才能开始本任务） */
  depends: string[]
  /** 并行组（同组任务可并行执行） */
  group?: string
  /** 任务描述 */
  desc: string
}

/**
 * 月结任务 DAG
 *
 * 阶段①：记账与审核（7步串行）
 * 阶段②：总账检查（9步并行 DAG，3组）
 */
export const TASK_DAG: TaskNode[] = [
  // ─── 阶段① 记账与审核（串行） ───
  {
    id: 'Z10', name: '记账类业务处理', phase: 1, type: 'manual',
    depends: [],
    desc: '请先完成股份支付、费用预提等记账类业务处理。',
  },
  {
    id: 'Z11', name: '凭证审核', phase: 1, type: 'auto',
    depends: ['Z10'],
    desc: '自动执行25条凭证审核规则，检查异常凭证。',
  },
  {
    id: 'Z12', name: '进项核对', phase: 1, type: 'manual',
    depends: ['Z11'],
    desc: '电子税务局下载勾选抵扣进项，用小程序进行核对。',
  },
  {
    id: 'Z13', name: '销项核对', phase: 1, type: 'manual',
    depends: ['Z12'],
    desc: '电子税务局导出销项发票明细和ERP收入税金核对表进行核对。',
  },
  {
    id: 'Z14', name: '增值税自动结转', phase: 1, type: 'auto',
    depends: ['Z13'],
    desc: '根据进销项差额自动生成增值税结转凭证。',
  },
  {
    id: 'Z15', name: '附加税计提', phase: 1, type: 'auto',
    depends: ['Z14'],
    desc: '根据未交增值税按7%/3%/2%自动计提附加税。',
  },
  {
    id: 'Z16', name: '季度印花税', phase: 1, type: 'manual',
    depends: ['Z15'],
    desc: '按照印花税底稿，计提印花税。',
  },

  // ─── 阶段② 总账检查（并行 DAG） ───
  // Group A: 5项独立检查（并行）
  {
    id: 'Z17', name: '货币资金余额', phase: 2, type: 'check',
    depends: ['Z16'], group: 'A',
    desc: '检查各银行账户余额是否正常。',
  },
  {
    id: 'Z18', name: '应付未过账', phase: 2, type: 'check',
    depends: ['Z16'], group: 'A',
    desc: '检查是否有应付发票未过账。',
  },
  {
    id: 'Z19', name: '应收未过账', phase: 2, type: 'check',
    depends: ['Z16'], group: 'A',
    desc: '检查是否有应收发票未过账。',
  },
  {
    id: 'Z20', name: '成本模块例外', phase: 2, type: 'check',
    depends: ['Z16'], group: 'A',
    desc: '检查成本模块是否有偏差超阈值的例外。',
  },
  {
    id: 'Z21', name: '资产模块例外', phase: 2, type: 'check',
    depends: ['Z16'], group: 'A',
    desc: '检查资产折旧是否有异常。',
  },
  // Group B: 2项库存检查（依赖 Group A 全部完成）
  {
    id: 'Z22', name: '物料单价检查', phase: 2, type: 'check',
    depends: ['Z17', 'Z18', 'Z19', 'Z20', 'Z21'], group: 'B',
    desc: '检查物料标准成本与实际成本差异。',
  },
  {
    id: 'Z23', name: '发出商品余额', phase: 2, type: 'check',
    depends: ['Z17', 'Z18', 'Z19', 'Z20', 'Z21'], group: 'B',
    desc: '检查发出商品前端余额与总账余额差异。',
  },
  // Group C: 2项接收检查（依赖 Group B 全部完成）
  {
    id: 'Z24', name: '接收未入库', phase: 2, type: 'check',
    depends: ['Z22', 'Z23'], group: 'C',
    desc: '检查已接收但未入库的物料。',
  },
  {
    id: 'Z25', name: '接收未匹配', phase: 2, type: 'check',
    depends: ['Z22', 'Z23'], group: 'C',
    desc: '检查已接收但未匹配发票的物料。',
  },
]

/** 按 ID 快速查找 */
export const TASK_MAP = new Map(TASK_DAG.map(t => [t.id, t]))

/** 获取某阶段的所有任务 */
export function getPhase(phase: Phase): TaskNode[] {
  return TASK_DAG.filter(t => t.phase === phase)
}

/** 获取某组的所有任务 */
export function getGroup(group: string): TaskNode[] {
  return TASK_DAG.filter(t => t.group === group)
}
