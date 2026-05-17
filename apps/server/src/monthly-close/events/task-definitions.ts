/**
 * 月结任务定义 (阶段①+②, 16步)
 */

export interface TaskDef {
  id: string
  name: string
  type: 'manual' | 'lg' | 'rpa'
  phase: 1 | 2
  group?: 'A' | 'B' | 'C'
}

export const TASKS: TaskDef[] = [
  // Phase 1: 记账与审核 (7步串行)
  { id: 'Z10', name: '记账类业务处理', type: 'manual', phase: 1 },
  { id: 'Z11', name: '凭证审核', type: 'lg', phase: 1 },
  { id: 'Z12', name: '进项核对', type: 'manual', phase: 1 },
  { id: 'Z13', name: '销项核对', type: 'manual', phase: 1 },
  { id: 'Z14', name: '增值税自动结转', type: 'lg', phase: 1 },
  { id: 'Z15', name: '附加税计提', type: 'lg', phase: 1 },
  { id: 'Z16', name: '季度印花税', type: 'manual', phase: 1 },

  // Phase 2: 总账检查 (9步并行 DAG)
  { id: 'Z17', name: '货币资金余额', type: 'lg', phase: 2, group: 'A' },
  { id: 'Z18', name: '应付未过账', type: 'lg', phase: 2, group: 'A' },
  { id: 'Z19', name: '应收未过账', type: 'lg', phase: 2, group: 'A' },
  { id: 'Z20', name: '成本模块例外', type: 'lg', phase: 2, group: 'A' },
  { id: 'Z21', name: '资产模块例外', type: 'lg', phase: 2, group: 'A' },
  { id: 'Z22', name: '物料单价检查', type: 'lg', phase: 2, group: 'B' },
  { id: 'Z23', name: '发出商品余额', type: 'lg', phase: 2, group: 'B' },
  { id: 'Z24', name: '接收未入库', type: 'lg', phase: 2, group: 'C' },
  { id: 'Z25', name: '接收未匹配', type: 'lg', phase: 2, group: 'C' },
]

export const PHASES: Record<number, string> = {
  1: '① 记账与审核',
  2: '② 总账检查',
}

export const CK_DAG = {
  groupA: ['Z17', 'Z18', 'Z19', 'Z20', 'Z21'],
  groupB: ['Z22', 'Z23'],
  groupC: ['Z24', 'Z25'],
}

/** 模拟公司数据 */
export const COMPANIES = [
  { code: '146', name: '杰瑞绿洲（新疆）环保科技有限公司', user: '于军华' },
  { code: '182', name: '182', user: '于军华' },
  { code: '183', name: '杰瑞资源再生（河南）有限公司', user: '于军华' },
  { code: '184', name: '杰瑞绿色资源再生（郑州）有限公司', user: '于军华' },
]
