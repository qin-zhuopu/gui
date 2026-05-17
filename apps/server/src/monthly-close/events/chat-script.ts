/**
 * 月结聊天脚本 (Chat Script)
 *
 * 定义每个任务在每个状态下应该输出什么 Markdown 内容、
 * 提供什么操作按钮、以及后续聊天建议。
 *
 * 这是整个月结聊天的"剧本"，状态机编排的核心。
 */

// ─── 类型定义 ───

export type TaskStatus = 'pending' | 'running' | 'done' | 'error' | 'skipped'

export interface TaskAction {
  id: string
  label: string
  primary?: boolean
  /** 点击后的下一步任务 */
  nextTask?: string
  /** 点击后任务状态变为 */
  resultStatus?: TaskStatus
}

export interface TaskScript {
  id: string
  name: string
  phase: 1 | 2
  type: 'manual' | 'auto' | 'check'
  /** 任务开始时输出的文本 */
  startText: string
  /** 任务需要用户操作时的提示 */
  promptText?: string
  /** 可用操作 */
  actions?: TaskAction[]
  /** 自动任务完成后的输出 */
  doneText?: string
  /** 是否有 widget 数据展示 */
  hasWidget?: boolean
  /** widget 标题 */
  widgetTitle?: string
  /** 后续聊天建议（任务完成后） */
  followUpHints?: string[]
  /** 错误时的输出模板 */
  errorTemplate?: string
  /** 跳过时的输出 */
  skipText?: string
}

// ─── 阶段① 脚本：记账与审核 (Z10-Z16, 串行) ───

export const PHASE1_SCRIPT: TaskScript[] = [
  {
    id: 'Z10',
    name: '记账类业务处理',
    phase: 1,
    type: 'manual',
    startText: '**[Z10]** 记账类业务处理\n\n请先完成以下工作：\n- 股份支付\n- 费用预提\n- 其他记账类业务\n',
    promptText: '确认以上业务已全部处理完成：',
    actions: [
      { id: 'z10ok', label: '已完成', primary: true, resultStatus: 'done' },
    ],
    doneText: '**[Z10]** 记账类业务处理 ✅ 已确认完成',
    followUpHints: ['查看凭证审核结果', '跳到下一步'],
  },
  {
    id: 'Z11',
    name: '凭证审核',
    phase: 1,
    type: 'check',
    startText: '**[Z11]** 凭证审核（25条规则）执行中...\n',
    hasWidget: true,
    widgetTitle: 'Z11 凭证审核',
    errorTemplate: '发现 **{count}笔异常凭证**：',
    promptText: '请决定处理方式：',
    actions: [
      { id: 'z11s', label: '强制跳过', resultStatus: 'skipped' },
      { id: 'z11f', label: '修复后重试', primary: true, resultStatus: 'done' },
    ],
    doneText: '**[Z11]** 凭证审核通过 ✅',
    skipText: '**[Z11]** 已强制跳过 ⚠️ 3笔违规凭证未处理',
    followUpHints: ['查看违规详情', '继续下一步'],
  },
  {
    id: 'Z12',
    name: '进项核对',
    phase: 1,
    type: 'manual',
    startText: '**[Z12]** 进项核对\n\n操作步骤：\n1. 电子税务局下载勾选抵扣进项\n2. 用小程序进行核对\n',
    promptText: '请确认进项核对结果：',
    actions: [
      { id: 'z12s', label: '强制跳过', resultStatus: 'skipped' },
      { id: 'z12m', label: '已完成', primary: true, resultStatus: 'done' },
    ],
    doneText: '**[Z12]** 进项核对完成 ✅',
    skipText: '**[Z12]** 进项核对已跳过 ⚠️',
    followUpHints: ['继续销项核对'],
  },
  {
    id: 'Z13',
    name: '销项核对',
    phase: 1,
    type: 'manual',
    startText: '**[Z13]** 销项核对\n\n操作步骤：\n1. 电子税务局导出销项发票明细\n2. 与ERP收入税金核对表进行核对\n',
    promptText: '请确认销项核对结果：',
    actions: [
      { id: 'z13s', label: '强制跳过', resultStatus: 'skipped' },
      { id: 'z13m', label: '已完成', primary: true, resultStatus: 'done' },
    ],
    doneText: '**[Z13]** 销项核对完成 ✅',
    skipText: '**[Z13]** 销项核对已跳过 ⚠️',
    followUpHints: ['继续增值税结转'],
  },
  {
    id: 'Z14',
    name: '增值税自动结转',
    phase: 1,
    type: 'auto',
    startText: '**[Z14]** 增值税结转执行中...\n',
    hasWidget: true,
    widgetTitle: 'Z14 凭证',
    doneText: '**[Z14]** 增值税结转完成 ✅ 生成凭证 GL-{ec}-04-VAT-001',
    followUpHints: ['查看凭证详情', '继续附加税'],
  },
  {
    id: 'Z15',
    name: '附加税计提',
    phase: 1,
    type: 'auto',
    startText: '**[Z15]** 附加税计提执行中...\n',
    hasWidget: true,
    widgetTitle: 'Z15 凭证',
    doneText: '**[Z15]** 附加税计提完成 ✅ 生成凭证 GL-{ec}-04-TAX-002',
    followUpHints: ['查看凭证详情', '继续印花税'],
  },
  {
    id: 'Z16',
    name: '季度印花税',
    phase: 1,
    type: 'manual',
    startText: '**[Z16]** 季度印花税\n\n按照印花税底稿，计提印花税。\n',
    promptText: '请确认印花税计提完成：',
    actions: [
      { id: 'z16s', label: '强制跳过', resultStatus: 'skipped' },
      { id: 'z16m', label: '已完成', primary: true, resultStatus: 'done' },
    ],
    doneText: '**[Z16]** 季度印花税完成 ✅',
    skipText: '**[Z16]** 季度印花税已跳过 ⚠️',
    followUpHints: ['进入总账检查阶段'],
  },
]

// ─── 阶段② 脚本：总账检查 (Z17-Z25, 并行 DAG) ───

export const PHASE2_SCRIPT: TaskScript[] = [
  // Group A: 5项并行
  {
    id: 'Z17',
    name: '货币资金余额',
    phase: 2,
    type: 'check',
    startText: '**Z17** 货币资金余额检查',
    errorTemplate: '货币资金余额异常 — {detail}',
    promptText: '请处理货币资金异常：',
    actions: [
      { id: 'z17s', label: '强制跳过', resultStatus: 'skipped' },
      { id: 'z17f', label: '修复后重试', primary: true, resultStatus: 'done' },
    ],
    doneText: 'Z17 修复通过 ✅',
    skipText: 'Z17 已跳过 ⚠️',
  },
  {
    id: 'Z18',
    name: '应付未过账',
    phase: 2,
    type: 'check',
    startText: '**Z18** 应付未过账检查',
    errorTemplate: '应付未过账 — {count}笔未过账发票',
    promptText: '请处理应付未过账：',
    actions: [
      { id: 'z18s', label: '强制跳过', resultStatus: 'skipped' },
      { id: 'z18f', label: '修复后重试', primary: true, resultStatus: 'done' },
    ],
    doneText: 'Z18 修复通过 ✅',
    skipText: 'Z18 已跳过 ⚠️',
  },
  {
    id: 'Z19',
    name: '应收未过账',
    phase: 2,
    type: 'check',
    startText: '**Z19** 应收未过账检查',
    doneText: 'Z19 检查通过 ✅',
  },
  {
    id: 'Z20',
    name: '成本模块例外',
    phase: 2,
    type: 'check',
    startText: '**Z20** 成本模块例外检查',
    errorTemplate: '成本模块例外 — {detail}',
    promptText: '请处理成本例外：',
    actions: [
      { id: 'z20s', label: '强制跳过', resultStatus: 'skipped' },
      { id: 'z20f', label: '修复后重试', primary: true, resultStatus: 'done' },
    ],
    doneText: 'Z20 修复通过 ✅',
    skipText: 'Z20 已跳过 ⚠️',
  },
  {
    id: 'Z21',
    name: '资产模块例外',
    phase: 2,
    type: 'check',
    startText: '**Z21** 资产模块例外检查',
    errorTemplate: '资产模块例外 — {detail}',
    promptText: '请处理资产例外：',
    actions: [
      { id: 'z21s', label: '强制跳过', resultStatus: 'skipped' },
      { id: 'z21f', label: '修复后重试', primary: true, resultStatus: 'done' },
    ],
    doneText: 'Z21 修复通过 ✅',
    skipText: 'Z21 已跳过 ⚠️',
  },
  // Group B: 2项并行
  {
    id: 'Z22',
    name: '物料单价检查',
    phase: 2,
    type: 'check',
    startText: '**Z22** 物料单价检查',
    doneText: 'Z22 检查通过 ✅ 差异=0',
  },
  {
    id: 'Z23',
    name: '发出商品余额',
    phase: 2,
    type: 'check',
    startText: '**Z23** 发出商品余额检查',
    errorTemplate: '发出商品差异 — ¥{amount}',
    promptText: '请处理发出商品差异：',
    actions: [
      { id: 'z23s', label: '强制跳过', resultStatus: 'skipped' },
      { id: 'z23f', label: '修复后重试', primary: true, resultStatus: 'done' },
    ],
    doneText: 'Z23 修复通过 ✅',
    skipText: 'Z23 已跳过 ⚠️',
  },
  // Group C: 2项并行
  {
    id: 'Z24',
    name: '接收未入库',
    phase: 2,
    type: 'check',
    startText: '**Z24** 接收未入库检查',
    doneText: 'Z24 检查通过 ✅',
  },
  {
    id: 'Z25',
    name: '接收未匹配',
    phase: 2,
    type: 'check',
    startText: '**Z25** 接收未匹配检查',
    doneText: 'Z25 检查通过 ✅',
  },
]

// ─── DAG 编排定义 ───

export interface DAGGroup {
  id: string
  label: string
  tasks: string[]
  /** 依赖哪个 group 完成后才能开始 */
  dependsOn?: string
}

export const PHASE2_DAG: DAGGroup[] = [
  { id: 'A', label: 'Group A · 5项独立检查', tasks: ['Z17', 'Z18', 'Z19', 'Z20', 'Z21'] },
  { id: 'B', label: 'Group B · 库存检查', tasks: ['Z22', 'Z23'], dependsOn: 'A' },
  { id: 'C', label: 'Group C · 接收检查', tasks: ['Z24', 'Z25'], dependsOn: 'B' },
]

// ─── 状态机转换规则 ───

export interface StateTransition {
  /** 当前等待操作的任务 */
  currentTask: string
  /** 用户操作 actionId */
  actionId: string
  /** 任务结果状态 */
  resultStatus: TaskStatus
  /** 下一个等待操作的任务（null = 当前阶段完成） */
  nextTask: string | null
}

/** 阶段① 状态转换表（串行） */
export const PHASE1_TRANSITIONS: StateTransition[] = [
  { currentTask: 'Z10', actionId: 'z10ok', resultStatus: 'done', nextTask: 'Z11' },
  { currentTask: 'Z11', actionId: 'z11f', resultStatus: 'done', nextTask: 'Z12' },
  { currentTask: 'Z11', actionId: 'z11s', resultStatus: 'skipped', nextTask: 'Z12' },
  { currentTask: 'Z12', actionId: 'z12m', resultStatus: 'done', nextTask: 'Z13' },
  { currentTask: 'Z12', actionId: 'z12s', resultStatus: 'skipped', nextTask: 'Z13' },
  { currentTask: 'Z13', actionId: 'z13m', resultStatus: 'done', nextTask: 'Z14' }, // Z14/Z15 自动
  { currentTask: 'Z13', actionId: 'z13s', resultStatus: 'skipped', nextTask: 'Z14' },
  { currentTask: 'Z16', actionId: 'z16m', resultStatus: 'done', nextTask: null }, // 阶段①完成
  { currentTask: 'Z16', actionId: 'z16s', resultStatus: 'skipped', nextTask: null },
]

/** 阶段② 异常处理顺序（Group A 中有异常的任务按此顺序处理） */
export const PHASE2_ERROR_QUEUE = ['Z17', 'Z18', 'Z20', 'Z21', 'Z23']

// ─── 聊天建议模板 ───

export const CHAT_SUGGESTIONS = {
  /** 初始欢迎 */
  welcome: ['开始月结', '查看待办', '帮助'],
  /** 阶段①进行中 */
  phase1InProgress: ['查看当前进度', '跳过当前步骤'],
  /** 阶段①完成 */
  phase1Done: ['继续总账检查', '查看阶段①汇总'],
  /** 阶段②进行中 */
  phase2InProgress: ['查看 DAG 进度', '全部跳过'],
  /** 全部完成 */
  allDone: ['查看月结汇总', '导出报告', '开始下一家'],
}

// ─── 模拟数据配置（mock 场景下哪些任务会报错） ───

export const MOCK_ERRORS: Record<string, { count?: number; detail?: string; amount?: string }> = {
  Z11: { count: 3 },
  Z17: { detail: '工行美元户余额为负 -$1,200' },
  Z18: { count: 2 },
  Z20: { detail: 'M-20264偏差超15%' },
  Z21: { detail: 'FA-0892折旧异常' },
  Z23: { amount: '0.04' },
}

/** 获取任务脚本 */
export function getTaskScript(taskId: string): TaskScript | undefined {
  return [...PHASE1_SCRIPT, ...PHASE2_SCRIPT].find(t => t.id === taskId)
}

/** 获取状态转换 */
export function getTransition(currentTask: string, actionId: string): StateTransition | undefined {
  return PHASE1_TRANSITIONS.find(t => t.currentTask === currentTask && t.actionId === actionId)
}

/** 判断任务是否会报错（mock） */
export function willTaskError(taskId: string): boolean {
  return taskId in MOCK_ERRORS
}

/** 获取错误详情 */
export function getErrorDetail(taskId: string): string {
  const script = getTaskScript(taskId)
  const mockErr = MOCK_ERRORS[taskId]
  if (!script?.errorTemplate || !mockErr) return ''
  let text = script.errorTemplate
  if (mockErr.count) text = text.replace('{count}', String(mockErr.count))
  if (mockErr.detail) text = text.replace('{detail}', mockErr.detail)
  if (mockErr.amount) text = text.replace('{amount}', mockErr.amount)
  return text
}
