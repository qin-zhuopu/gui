/**
 * 阶段② Runner: 总账检查 (Z17-Z25, 9步并行 DAG)
 *
 * Group A (5项并行) → Group B (2项并行) → Group C (2项并行)
 */

import { Subscriber } from 'rxjs'
import { buildChecksDAGHtml, buildCheckDetailHtml } from './mock-data'
import type { SessionState, WorkflowEvent } from './phase1-runner'

function emit(sub: Subscriber<WorkflowEvent>, event: WorkflowEvent) {
  sub.next(event)
}

function delay(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms))
}

interface CheckItem {
  id: string
  name: string
  group: 'A' | 'B' | 'C'
  state: 'wt' | 'rn' | 'dn' | 'err' | 'skip'
  result: string
  detail?: string
}

/** 初始化9个检查项 */
function initChecks(): CheckItem[] {
  return [
    { id: 'Z17', name: '货币资金', group: 'A', state: 'wt', result: '' },
    { id: 'Z18', name: '应付未过账', group: 'A', state: 'wt', result: '' },
    { id: 'Z19', name: '应收未过账', group: 'A', state: 'wt', result: '' },
    { id: 'Z20', name: '成本例外', group: 'A', state: 'wt', result: '' },
    { id: 'Z21', name: '资产例外', group: 'A', state: 'wt', result: '' },
    { id: 'Z22', name: '物料单价', group: 'B', state: 'wt', result: '' },
    { id: 'Z23', name: '发出商品', group: 'B', state: 'wt', result: '' },
    { id: 'Z24', name: '接收未入库', group: 'C', state: 'wt', result: '' },
    { id: 'Z25', name: '接收未匹配', group: 'C', state: 'wt', result: '' },
  ]
}

/** 发送 DAG 检查面板 */
function emitChecksTab(sub: Subscriber<WorkflowEvent>, checks: CheckItem[]) {
  emit(sub, {
    type: 'tab:update',
    tab: {
      id: 'zc1',
      label: 'ZC1 检查',
      widget_code: buildChecksDAGHtml({ checks }),
    },
  })
}

/** 发送任务状态事件 */
function emitTaskStates(sub: Subscriber<WorkflowEvent>, session: SessionState, checks: CheckItem[]) {
  checks.forEach(c => {
    session.taskStates[c.id] = c.state
    emit(sub, { type: 'task:state', taskId: c.id, state: c.state })
  })
}

/**
 * 运行阶段② (从 Group A 开始)
 */
export async function runPhase2(
  sub: Subscriber<WorkflowEvent>,
  session: SessionState,
): Promise<SessionState> {
  const { companyCode: ec, companyName: en } = session
  const checks = initChecks()

  // 存到 session 供 action handler 使用
  ;(session as any)._checks = checks

  // 阶段分隔
  emit(sub, { type: 'chat:stage', phase: 2 })

  // ZC1 进入 running
  session.taskStates['ZC1'] = 'rn'
  emit(sub, { type: 'task:state', taskId: 'ZC1', state: 'rn' })

  // ── Group A: 5 项并行 ──
  // 全部标记 running
  checks.filter(c => c.group === 'A').forEach(c => { c.state = 'rn' })
  emitTaskStates(sub, session, checks.filter(c => c.group === 'A'))

  emit(sub, { type: 'chat:typing', show: true })
  await delay(300)
  emit(sub, { type: 'chat:typing', show: false })

  emit(sub, {
    type: 'chat:message',
    role: 'ai',
    content: `<b>[ZC1] 总账检查</b> 9项并行DAG → 右侧查看\nGroup A（5项）并行执行中...`,
    html: true,
  })
  emitChecksTab(sub, checks)

  await delay(500)

  // Group A 结果
  // Z19 通过
  checks[2].state = 'dn'
  checks[2].result = '<span class="cg">通过</span>'
  session.taskStates['Z19'] = 'dn'

  // Z17 异常: 货币资金余额<0
  checks[0].state = 'err'
  checks[0].result = '<span class="cr">余额&lt;0</span>'
  checks[0].detail = buildCheckDetailHtml({
    insight: '工行美元户余额为负。<a>查看本月美元收款记录</a>',
    headers: ['科目', '子目', '币种', '原币金额', '折换金额'],
    rows: [['100201', '03', 'USD', '<span class="cr">-1,200</span>', '<span class="cr">-8,520</span>']],
    errorRows: [0],
  })
  session.taskStates['Z17'] = 'err'

  // Z18 异常: 应付未过账
  checks[1].state = 'err'
  checks[1].result = '<span class="cr">2笔</span>'
  checks[1].detail = buildCheckDetailHtml({
    insight: '2笔应付发票未过账。',
    headers: ['发票号', '供应商', '金额', '状态'],
    rows: [
      [`INV-${ec}-04-0088`, '华能集团', '<span class="cr">¥35,200</span>', '<span class="cr">未过账</span>'],
      [`INV-${ec}-04-0091`, '中石化', '<span class="cr">¥22,600</span>', '<span class="cr">未过账</span>'],
    ],
    errorRows: [0, 1],
  })
  session.taskStates['Z18'] = 'err'

  // Z20 异常: 成本例外
  checks[3].state = 'err'
  checks[3].result = '<span class="cr">1条</span>'
  checks[3].detail = buildCheckDetailHtml({
    insight: '成本模块1条例外，M-20264偏差超15%。',
    headers: ['物料编码', '描述', '标准成本', '实际成本', '偏差率'],
    rows: [['M-20264', '液压泵总成', '¥12,500', '<span class="cr">¥14,680</span>', '<span class="cr">17.4%</span>']],
    errorRows: [0],
  })
  session.taskStates['Z20'] = 'err'

  // Z21 异常: 资产例外
  checks[4].state = 'err'
  checks[4].result = '<span class="cr">1条</span>'
  checks[4].detail = buildCheckDetailHtml({
    insight: '资产折旧异常，FA-0892不符。',
    headers: ['资产编号', '描述', '预期折旧', '实际折旧', '差异'],
    rows: [['FA-0892', '办公楼装修', '¥8,333', '<span class="cr">¥6,250</span>', '<span class="cr">¥-2,083</span>']],
    errorRows: [0],
  })
  session.taskStates['Z21'] = 'err'

  // 更新 tab 和状态
  emitTaskStates(sub, session, checks)
  emitChecksTab(sub, checks)

  emit(sub, {
    type: 'chat:message',
    role: 'ai',
    content: `<b>Group A 并行完成：</b>Z19 ✅ | Z17 Z18 Z20 Z21 ⚠️\n请逐项处理异常：`,
    html: true,
  })

  // ── Z17 等待用户处理 ──
  session.nextAction = 'Z17'
  emit(sub, {
    type: 'chat:actions',
    taskId: 'Z17',
    content: 'Z17 货币资金 — 余额&lt;0',
    actions: [
      { id: 'z17s', label: '强制跳过' },
      { id: 'z17f', label: '修复后重试', variant: 'primary' },
    ],
  })
  return session
}

/**
 * 处理阶段②的用户操作
 */
export async function handlePhase2Action(
  sub: Subscriber<WorkflowEvent>,
  session: SessionState,
  actionId: string,
): Promise<SessionState> {
  const checks: CheckItem[] = (session as any)._checks || initChecks()
  const na = session.nextAction

  // ── Z17 处理 ──
  if (na === 'Z17') {
    if (actionId === 'z17s') {
      checks[0].state = 'skip'
      checks[0].result = '已跳过'
      session.skippedItems.push('Z17 货币资金余额<0')
      emit(sub, { type: 'chat:message', role: 'ai', content: 'Z17 已跳过 ⚠️' })
    } else {
      checks[0].state = 'dn'
      checks[0].result = '通过'
      emit(sub, { type: 'chat:message', role: 'ai', content: 'Z17 修复通过 ✅' })
    }
    session.taskStates['Z17'] = checks[0].state
    emit(sub, { type: 'task:state', taskId: 'Z17', state: checks[0].state })
    emitChecksTab(sub, checks)

    // → Z18
    session.nextAction = 'Z18'
    emit(sub, {
      type: 'chat:actions',
      taskId: 'Z18',
      content: 'Z18 应付未过账 — 2笔',
      actions: [
        { id: 'z18s', label: '强制跳过' },
        { id: 'z18f', label: '修复后重试', variant: 'primary' },
      ],
    })
    return session
  }

  // ── Z18 处理 ──
  if (na === 'Z18') {
    if (actionId === 'z18s') {
      checks[1].state = 'skip'
      checks[1].result = '已跳过'
      session.skippedItems.push('Z18 应付未过账2笔')
      emit(sub, { type: 'chat:message', role: 'ai', content: 'Z18 已跳过 ⚠️' })
    } else {
      checks[1].state = 'dn'
      checks[1].result = '通过'
      emit(sub, { type: 'chat:message', role: 'ai', content: 'Z18 修复通过 ✅' })
    }
    session.taskStates['Z18'] = checks[1].state
    emit(sub, { type: 'task:state', taskId: 'Z18', state: checks[1].state })
    emitChecksTab(sub, checks)

    // → Z20
    session.nextAction = 'Z20'
    emit(sub, {
      type: 'chat:actions',
      taskId: 'Z20',
      content: 'Z20 成本例外 — 1条',
      actions: [
        { id: 'z20s', label: '强制跳过' },
        { id: 'z20f', label: '修复后重试', variant: 'primary' },
      ],
    })
    return session
  }

  // ── Z20 处理 ──
  if (na === 'Z20') {
    if (actionId === 'z20s') {
      checks[3].state = 'skip'
      checks[3].result = '已跳过'
      session.skippedItems.push('Z20 成本模块例外')
      emit(sub, { type: 'chat:message', role: 'ai', content: 'Z20 已跳过 ⚠️' })
    } else {
      checks[3].state = 'dn'
      checks[3].result = '通过'
      emit(sub, { type: 'chat:message', role: 'ai', content: 'Z20 修复通过 ✅' })
    }
    session.taskStates['Z20'] = checks[3].state
    emit(sub, { type: 'task:state', taskId: 'Z20', state: checks[3].state })
    emitChecksTab(sub, checks)

    // → Z21
    session.nextAction = 'Z21'
    emit(sub, {
      type: 'chat:actions',
      taskId: 'Z21',
      content: 'Z21 资产例外 — 1条',
      actions: [
        { id: 'z21s', label: '强制跳过' },
        { id: 'z21f', label: '修复后重试', variant: 'primary' },
      ],
    })
    return session
  }

  // ── Z21 处理 → Group A 完成, 进入 Group B ──
  if (na === 'Z21') {
    if (actionId === 'z21s') {
      checks[4].state = 'skip'
      checks[4].result = '已跳过'
      session.skippedItems.push('Z21 资产模块例外')
      emit(sub, { type: 'chat:message', role: 'ai', content: 'Z21 已跳过 ⚠️' })
    } else {
      checks[4].state = 'dn'
      checks[4].result = '通过'
      emit(sub, { type: 'chat:message', role: 'ai', content: 'Z21 修复通过 ✅' })
    }
    session.taskStates['Z21'] = checks[4].state
    emit(sub, { type: 'task:state', taskId: 'Z21', state: checks[4].state })
    emitChecksTab(sub, checks)

    emit(sub, {
      type: 'chat:message',
      role: 'ai',
      content: 'Group A ✅ → Group B（2项并行）...',
    })

    // ── Group B ──
    checks[5].state = 'rn'
    checks[6].state = 'rn'
    session.taskStates['Z22'] = 'rn'
    session.taskStates['Z23'] = 'rn'
    emit(sub, { type: 'task:state', taskId: 'Z22', state: 'rn' })
    emit(sub, { type: 'task:state', taskId: 'Z23', state: 'rn' })
    emitChecksTab(sub, checks)

    await delay(400)

    // Z22 通过
    checks[5].state = 'dn'
    checks[5].result = '<span class="cg">差异=0</span>'
    session.taskStates['Z22'] = 'dn'
    emit(sub, { type: 'task:state', taskId: 'Z22', state: 'dn' })

    // Z23 异常
    checks[6].state = 'err'
    checks[6].result = '<span class="cr">0.04</span>'
    checks[6].detail = buildCheckDetailHtml({
      insight: '发出商品差异¥0.04，尾差。',
      headers: ['科目', '前端余额', '总账余额', '差异'],
      rows: [['1405', '¥2,345,678.96', '¥2,345,679.00', '<span class="cr">¥-0.04</span>']],
      errorRows: [0],
    })
    session.taskStates['Z23'] = 'err'
    emit(sub, { type: 'task:state', taskId: 'Z23', state: 'err' })
    emitChecksTab(sub, checks)

    emit(sub, {
      type: 'chat:message',
      role: 'ai',
      content: `<b>Group B：</b>Z22 ✅ | Z23 ⚠️ ¥0.04`,
      html: true,
    })

    session.nextAction = 'Z23'
    emit(sub, {
      type: 'chat:actions',
      taskId: 'Z23',
      content: 'Z23 发出商品差异¥0.04',
      actions: [
        { id: 'z23s', label: '强制跳过' },
        { id: 'z23f', label: '修复后重试', variant: 'primary' },
      ],
    })
    return session
  }

  // ── Z23 处理 → Group B 完成, 进入 Group C ──
  if (na === 'Z23') {
    if (actionId === 'z23s') {
      checks[6].state = 'skip'
      checks[6].result = '已跳过'
      session.skippedItems.push('Z23 发出商品差异¥0.04')
      emit(sub, { type: 'chat:message', role: 'ai', content: 'Z23 已跳过 ⚠️' })
    } else {
      checks[6].state = 'dn'
      checks[6].result = '通过'
      emit(sub, { type: 'chat:message', role: 'ai', content: 'Z23 修复通过 ✅' })
    }
    session.taskStates['Z23'] = checks[6].state
    emit(sub, { type: 'task:state', taskId: 'Z23', state: checks[6].state })
    emitChecksTab(sub, checks)

    emit(sub, {
      type: 'chat:message',
      role: 'ai',
      content: 'Group B ✅ → Group C（2项并行）...',
    })

    // ── Group C ──
    checks[7].state = 'rn'
    checks[8].state = 'rn'
    session.taskStates['Z24'] = 'rn'
    session.taskStates['Z25'] = 'rn'
    emit(sub, { type: 'task:state', taskId: 'Z24', state: 'rn' })
    emit(sub, { type: 'task:state', taskId: 'Z25', state: 'rn' })
    emitChecksTab(sub, checks)

    await delay(300)

    // Z24 Z25 都通过
    checks[7].state = 'dn'
    checks[7].result = '<span class="cg">通过</span>'
    checks[8].state = 'dn'
    checks[8].result = '<span class="cg">通过</span>'
    session.taskStates['Z24'] = 'dn'
    session.taskStates['Z25'] = 'dn'
    emit(sub, { type: 'task:state', taskId: 'Z24', state: 'dn' })
    emit(sub, { type: 'task:state', taskId: 'Z25', state: 'dn' })
    emitChecksTab(sub, checks)

    const passed = checks.filter(c => c.state === 'dn').length
    const skp = checks.filter(c => c.state === 'skip').length

    session.taskStates['ZC1'] = 'dn'
    emit(sub, { type: 'task:state', taskId: 'ZC1', state: 'dn' })

    emit(sub, {
      type: 'chat:message',
      role: 'ai',
      content: `<b>[ZC1] 总账检查完成</b> ✅${passed}通过 ⏭${skp}跳过\n并行DAG 3组9项，比串行节省约40%`,
      html: true,
    })

    // 阶段② 完成
    session.nextAction = undefined
    emit(sub, { type: 'workflow:complete' })
    emit(sub, { type: 'done' })
    sub.complete()
    return session
  }

  return session
}
