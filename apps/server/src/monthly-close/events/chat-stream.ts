/**
 * 纯 Markdown 文本流生成器
 *
 * 核心原则：输出纯 Markdown 文本，前端只需拼接渲染。
 * 操作按钮通过 show-widget + postMessage 实现。
 * 状态机在后端维护，前端不感知业务逻辑。
 */

import { buildDataTableHtml, buildVoucherHtml, buildChecksDAGHtml, buildCheckDetailHtml } from './mock-data'
import { getChatConfig } from '../config'

export interface ChatSession {
  companyCode: string
  companyName: string
  currentPhase: number
  nextAction?: string
  taskStates: Record<string, string>
  vouchers: { id: string; desc: string; amt: string }[]
  skippedItems: string[]
  /** Phase 2 checks state */
  checks?: CheckItem[]
}

interface CheckItem {
  id: string
  name: string
  group: 'A' | 'B' | 'C'
  state: 'wt' | 'rn' | 'dn' | 'err' | 'skip'
  result: string
  detail?: string
}

// ─── Markdown 构建辅助 ───

/** 构建操作按钮 widget（show-widget 格式） */
function actionButton(actionId: string, label: string, primary = false): string {
  const style = primary
    ? 'padding:6px 14px;background:#e8600a;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px'
    : 'padding:6px 14px;border:1px solid #d0d0d0;background:#fff;border-radius:4px;cursor:pointer;font-size:12px'
  return `<button style="${style}" onclick="parent.postMessage({type:'action',actionId:'${actionId}'},'*')">${label}</button>`
}

/** 构建按钮组 HTML */
function actionButtonsHtml(buttons: { id: string; label: string; primary?: boolean }[]): string {
  const html = buttons.map(b => actionButton(b.id, b.label, b.primary)).join(' ')
  return `<div style="display:flex;gap:8px;padding:8px">${html}</div>`
}

/** 流式输出按钮组 widget */
async function writeActionButtons(write: StreamWriter, buttons: { id: string; label: string; primary?: boolean }[]) {
  await typeWidgetBlock(write, '', actionButtonsHtml(buttons))
}

/** 构建 show-widget 代码围栏（同步版，用于非流式场景） */
function widgetBlock(title: string, widgetCode: string): string {
  const json = JSON.stringify({ title, widget_code: widgetCode })
  return '\n```show-widget\n' + json + '\n```\n'
}

/** 阶段分隔线 */
function stageDivider(phase: number): string {
  const names: Record<number, string> = {
    1: '① 记账与审核',
    2: '② 总账检查',
    3: '③ 稽核与重估',
    4: '④ INTER导入',
    5: '⑤ 报表出具',
  }
  return `\n---\n\n## ${names[phase] || ''}\n\n---\n\n`
}

// ─── 流式输出接口 ───

/**
 * StreamWriter: 输出一个文本片段（token）
 * 前端收到后直接拼接：msg.content += token
 * 换行由文本中的 \n 字符表示
 */
export type StreamWriter = (token: string) => void

/** 逐段输出 show-widget 块（前端渐进式渲染） */
export async function typeWidgetBlock(write: StreamWriter, title: string, widgetCode: string) {
  const { widgetDelay } = getChatConfig()
  const json = JSON.stringify({ title, widget_code: widgetCode })

  // 围栏开始
  write('\n```show-widget\n')
  await delay(widgetDelay)

  // JSON 逐段输出
  const chunkSize = 80
  for (let i = 0; i < json.length; i += chunkSize) {
    write(json.slice(i, i + chunkSize))
    await delay(widgetDelay)
  }

  // 围栏结束
  write('\n```\n')
}

function delay(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms))
}

/** 步骤间延迟（模拟处理时间） */
function stepDelay(multiplier?: number): Promise<void> {
  const cfg = getChatConfig()
  const m = multiplier ?? cfg.stepMultiplier
  return delay(cfg.charDelay * m)
}

// ─── 阶段① 流生成 ───

/**
 * 生成阶段①的初始 Markdown 流（从 Z10 开始）
 */
export async function generateStartStream(
  write: StreamWriter,
  session: ChatSession,
): Promise<ChatSession> {
  const { companyName } = session

  // 阶段分隔
  write(stageDivider(1))

  // 欢迎消息
  write(`${companyName} 月结流程开始，当前期间 **2026年4月**。\n\n`)

  await stepDelay(4)

  // Z10: 记账类业务处理
  session.taskStates['Z10'] = 'rn'
  session.nextAction = 'Z10'

  write(`**[Z10]** 记账类业务处理，请先完成股份支付、费用预提等。\n`)
  await writeActionButtons(write, [{ id: 'z10ok', label: '已完成', primary: true }])

  return session
}

/**
 * 根据 actionId 继续阶段①流
 */
export async function generatePhase1ActionStream(
  write: StreamWriter,
  session: ChatSession,
  actionId: string,
): Promise<ChatSession> {
  const na = session.nextAction
  const { companyCode: ec, companyName: en } = session

  // ── Z10 完成 → Z11 ──
  if (na === 'Z10') {
    session.taskStates['Z10'] = 'dn'
    session.taskStates['Z11'] = 'rn'
    session.nextAction = 'Z11'

    await stepDelay(6)

    // Z11 凭证审核结果表格
    const tableHtml = buildDataTableHtml({
      insight: '🧠 <b>AI诊断：</b>3笔凭证违规。2笔为段值缺失（规则1、3），1笔为科目使用错误（规则10）。',
      headers: ['法人', '凭证号', '行', '科目段', '部门', '项目', 'OA', '不符合项'],
      rows: [
        [en, `JE-${ec}-04-0312`, '3', '管理费用', '财务部', '（空）', 'OA-001', '<span class="cr">规则1</span>'],
        [en, `JE-${ec}-04-0456`, '1', '销售费用-参展费', '销售事业部', '0', 'OA-015', '<span class="cr">规则3</span>'],
        [en, `JE-${ec}-04-0589`, '2', '6602', '锂电事业部', 'PRJ-001', 'OA-022', '<span class="cr">规则10</span>'],
      ],
      errorRows: [0, 1, 2],
    })

    write(`**[Z11]** 凭证审核（25条规则）执行中...\n\n`)
    await stepDelay(6)
    write(`发现 **3笔异常凭证**：\n`)
    await typeWidgetBlock(write, 'Z11 凭证审核', tableHtml)
    write(`\n请决定处理方式：\n`)
    await writeActionButtons(write, [
      { id: 'z11s', label: '强制跳过' },
      { id: 'z11f', label: '修复后重试', primary: true },
    ])

    return session
  }

  // ── Z11 处理 → Z12 ──
  if (na === 'Z11') {
    if (actionId === 'z11f') {
      await stepDelay(6)
      write(`**[Z11]** 重新校验通过 ✅\n\n`)
    } else {
      session.skippedItems.push('Z11 凭证审核3笔违规')
      write(`**[Z11]** 已强制跳过 ⚠️\n\n`)
    }
    session.taskStates['Z11'] = 'dn'
    session.taskStates['Z12'] = 'rn'
    session.nextAction = 'Z12'

    await stepDelay(4)
    write(`**[Z12]** 进项核对 — 电子税务局下载勾选抵扣进项，用小程序进行核对。\n`)
    await writeActionButtons(write, [
      { id: 'z12s', label: '强制跳过' },
      { id: 'z12m', label: '手工处理', primary: true },
    ])

    return session
  }

  // ── Z12 处理 → Z13 ──
  if (na === 'Z12') {
    session.taskStates['Z12'] = 'dn'
    session.taskStates['Z13'] = 'rn'
    session.nextAction = 'Z13'

    write(`**[Z12]** 进项核对完成 ✅\n\n`)
    await stepDelay(4)
    write(`**[Z13]** 销项核对 — 电子税务局导出销项发票明细和ERP收入税金核对表进行核对。\n`)
    await writeActionButtons(write, [
      { id: 'z13s', label: '强制跳过' },
      { id: 'z13m', label: '手工处理', primary: true },
    ])

    return session
  }

  // ── Z13 处理 → Z14 (自动) + Z15 (自动) → Z16 ──
  if (na === 'Z13') {
    session.taskStates['Z13'] = 'dn'

    write(`**[Z13]** 销项核对完成 ✅\n\n`)
    await stepDelay(4)

    // Z14 增值税自动结转
    session.taskStates['Z14'] = 'rn'
    write(`**[Z14]** 增值税结转执行中...\n`)
    await stepDelay(8)

    session.vouchers.push({ id: `GL-${ec}-04-VAT-001`, desc: '增值税结转', amt: '¥730,000' })
    const voucherHtml14 = buildVoucherHtml({
      title: '增值税结转凭证',
      insight: '🧠 折换余额 ¥730,000 > 0，自动触发结转。',
      entries: [
        ['应交税费-转出未交增值税', '¥730,000', ''],
        ['应交税费-未交增值税', '', '¥730,000'],
      ],
    })
    await typeWidgetBlock(write, 'Z14 凭证', voucherHtml14)
    session.taskStates['Z14'] = 'dn'
    write(`**[Z14]** 增值税结转完成 ✅\n\n`)

    await stepDelay(6)

    // Z15 附加税计提
    session.taskStates['Z15'] = 'rn'
    write(`**[Z15]** 附加税计提执行中...\n`)
    await stepDelay(6)

    session.vouchers.push({ id: `GL-${ec}-04-TAX-002`, desc: '附加税计提', amt: '¥87,600' })
    const voucherHtml15 = buildVoucherHtml({
      title: '附加税计提凭证',
      insight: '🧠 未交增值税 ¥730,000，按7%/3%/2%计提。',
      entries: [
        [`${ec}.640301 城建税`, '¥51,100', ''],
        [`${ec}.222105`, '', '¥51,100'],
        [`${ec}.640302 教育附加`, '¥21,900', ''],
        [`${ec}.222106`, '', '¥21,900'],
        [`${ec}.640303 地方教育附加`, '¥14,600', ''],
        [`${ec}.222107`, '', '¥14,600'],
      ],
    })
    await typeWidgetBlock(write, 'Z15 凭证', voucherHtml15)
    session.taskStates['Z15'] = 'dn'
    write(`**[Z15]** 附加税计提完成 ✅\n\n`)

    await stepDelay(4)

    // Z16 季度印花税
    session.taskStates['Z16'] = 'rn'
    session.nextAction = 'Z16'
    write(`**[Z16]** 季度印花税 — 按照印花税底稿，计提印花税。\n`)
    await writeActionButtons(write, [
      { id: 'z16s', label: '强制跳过' },
      { id: 'z16m', label: '手工处理', primary: true },
    ])

    return session
  }

  // ── Z16 处理 → 阶段①完成 → 进入阶段② ──
  if (na === 'Z16') {
    session.taskStates['Z16'] = 'dn'
    write(`**[Z16]** 季度印花税完成 ✅\n\n`)
    write(`阶段① 记账与审核 **全部完成** 🎉\n\n`)

    await stepDelay(6)

    // 进入阶段②
    return generatePhase2Stream(write, session)
  }

  return session
}

// ─── 阶段② 流生成 ───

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

/**
 * 生成阶段②初始流
 */
export async function generatePhase2Stream(
  write: StreamWriter,
  session: ChatSession,
): Promise<ChatSession> {
  const { companyCode: ec } = session
  session.currentPhase = 2
  const checks = initChecks()
  session.checks = checks

  write(stageDivider(2))
  write(`**[ZC1] 总账检查** — 9项并行DAG执行\n\n`)
  write(`Group A（5项独立检查）并行执行中...\n`)

  await stepDelay(8)

  // Group A 全部标记 running
  checks.filter(c => c.group === 'A').forEach(c => { c.state = 'rn' })

  await stepDelay(8)

  // Group A 结果
  checks[2].state = 'dn' // Z19 通过
  checks[2].result = '<span class="cg">通过</span>'
  session.taskStates['Z19'] = 'dn'

  // Z17 异常
  checks[0].state = 'err'
  checks[0].result = '<span class="cr">余额&lt;0</span>'
  checks[0].detail = buildCheckDetailHtml({
    insight: '工行美元户余额为负。',
    headers: ['科目', '子目', '币种', '原币金额', '折换金额'],
    rows: [['100201', '03', 'USD', '<span class="cr">-1,200</span>', '<span class="cr">-8,520</span>']],
    errorRows: [0],
  })
  session.taskStates['Z17'] = 'err'

  // Z18 异常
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

  // Z20 异常
  checks[3].state = 'err'
  checks[3].result = '<span class="cr">1条</span>'
  checks[3].detail = buildCheckDetailHtml({
    insight: '成本模块1条例外，M-20264偏差超15%。',
    headers: ['物料编码', '描述', '标准成本', '实际成本', '偏差率'],
    rows: [['M-20264', '液压泵总成', '¥12,500', '<span class="cr">¥14,680</span>', '<span class="cr">17.4%</span>']],
    errorRows: [0],
  })
  session.taskStates['Z20'] = 'err'

  // Z21 异常
  checks[4].state = 'err'
  checks[4].result = '<span class="cr">1条</span>'
  checks[4].detail = buildCheckDetailHtml({
    insight: '资产折旧异常，FA-0892不符。',
    headers: ['资产编号', '描述', '预期折旧', '实际折旧', '差异'],
    rows: [['FA-0892', '办公楼装修', '¥8,333', '<span class="cr">¥6,250</span>', '<span class="cr">¥-2,083</span>']],
    errorRows: [0],
  })
  session.taskStates['Z21'] = 'err'

  // 输出 DAG 面板
  const dagHtml = buildChecksDAGHtml({ checks })
  await typeWidgetBlock(write, 'ZC1 检查', dagHtml)

  write(`\n**Group A 并行完成：** Z19 ✅ | Z17 Z18 Z20 Z21 ⚠️\n\n`)
  write(`请逐项处理异常，先处理 Z17 货币资金：\n`)

  session.nextAction = 'Z17'
  await writeActionButtons(write, [
    { id: 'z17s', label: '强制跳过' },
    { id: 'z17f', label: '修复后重试', primary: true },
  ])

  return session
}

/**
 * 处理阶段②的用户操作
 */
export async function generatePhase2ActionStream(
  write: StreamWriter,
  session: ChatSession,
  actionId: string,
): Promise<ChatSession> {
  const checks = session.checks || initChecks()
  const na = session.nextAction

  // ── Z17 ──
  if (na === 'Z17') {
    if (actionId === 'z17s') {
      checks[0].state = 'skip'
      checks[0].result = '已跳过'
      session.skippedItems.push('Z17 货币资金余额<0')
      write(`Z17 已跳过 ⚠️\n\n`)
    } else {
      checks[0].state = 'dn'
      checks[0].result = '通过'
      write(`Z17 修复通过 ✅\n\n`)
    }
    session.taskStates['Z17'] = checks[0].state

    session.nextAction = 'Z18'
    write(`**Z18** 应付未过账 — 2笔未过账发票：\n`)
    await writeActionButtons(write, [
      { id: 'z18s', label: '强制跳过' },
      { id: 'z18f', label: '修复后重试', primary: true },
    ])
    return session
  }

  // ── Z18 ──
  if (na === 'Z18') {
    if (actionId === 'z18s') {
      checks[1].state = 'skip'
      checks[1].result = '已跳过'
      session.skippedItems.push('Z18 应付未过账2笔')
      write(`Z18 已跳过 ⚠️\n\n`)
    } else {
      checks[1].state = 'dn'
      checks[1].result = '通过'
      write(`Z18 修复通过 ✅\n\n`)
    }
    session.taskStates['Z18'] = checks[1].state

    session.nextAction = 'Z20'
    write(`**Z20** 成本例外 — 1条偏差超15%：\n`)
    await writeActionButtons(write, [
      { id: 'z20s', label: '强制跳过' },
      { id: 'z20f', label: '修复后重试', primary: true },
    ])
    return session
  }

  // ── Z20 ──
  if (na === 'Z20') {
    if (actionId === 'z20s') {
      checks[3].state = 'skip'
      checks[3].result = '已跳过'
      session.skippedItems.push('Z20 成本模块例外')
      write(`Z20 已跳过 ⚠️\n\n`)
    } else {
      checks[3].state = 'dn'
      checks[3].result = '通过'
      write(`Z20 修复通过 ✅\n\n`)
    }
    session.taskStates['Z20'] = checks[3].state

    session.nextAction = 'Z21'
    write(`**Z21** 资产例外 — 折旧异常1条：\n`)
    await writeActionButtons(write, [
      { id: 'z21s', label: '强制跳过' },
      { id: 'z21f', label: '修复后重试', primary: true },
    ])
    return session
  }

  // ── Z21 → Group A 完成, 进入 Group B ──
  if (na === 'Z21') {
    if (actionId === 'z21s') {
      checks[4].state = 'skip'
      checks[4].result = '已跳过'
      session.skippedItems.push('Z21 资产模块例外')
      write(`Z21 已跳过 ⚠️\n\n`)
    } else {
      checks[4].state = 'dn'
      checks[4].result = '通过'
      write(`Z21 修复通过 ✅\n\n`)
    }
    session.taskStates['Z21'] = checks[4].state

    write(`**Group A 全部处理完成** ✅ → Group B（2项库存检查）并行执行中...\n\n`)

    await stepDelay(6)

    // Group B 执行
    checks[5].state = 'rn'
    checks[6].state = 'rn'

    await stepDelay(6)

    // Z22 通过
    checks[5].state = 'dn'
    checks[5].result = '<span class="cg">差异=0</span>'
    session.taskStates['Z22'] = 'dn'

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

    // 更新 DAG 面板
    const dagHtml = buildChecksDAGHtml({ checks })
    await typeWidgetBlock(write, 'ZC1 检查', dagHtml)

    write(`**Group B：** Z22 ✅ | Z23 ⚠️ 差异¥0.04\n\n`)

    session.nextAction = 'Z23'
    await writeActionButtons(write, [
      { id: 'z23s', label: '强制跳过' },
      { id: 'z23f', label: '修复后重试', primary: true },
    ])
    return session
  }

  // ── Z23 → Group B 完成, 进入 Group C ──
  if (na === 'Z23') {
    if (actionId === 'z23s') {
      checks[6].state = 'skip'
      checks[6].result = '已跳过'
      session.skippedItems.push('Z23 发出商品差异¥0.04')
      write(`Z23 已跳过 ⚠️\n\n`)
    } else {
      checks[6].state = 'dn'
      checks[6].result = '通过'
      write(`Z23 修复通过 ✅\n\n`)
    }
    session.taskStates['Z23'] = checks[6].state

    write(`**Group B 完成** ✅ → Group C（2项接收检查）并行执行中...\n\n`)

    await stepDelay(6)

    // Group C 执行
    checks[7].state = 'rn'
    checks[8].state = 'rn'

    await stepDelay(4)

    // Z24 Z25 都通过
    checks[7].state = 'dn'
    checks[7].result = '<span class="cg">通过</span>'
    checks[8].state = 'dn'
    checks[8].result = '<span class="cg">通过</span>'
    session.taskStates['Z24'] = 'dn'
    session.taskStates['Z25'] = 'dn'

    const passed = checks.filter(c => c.state === 'dn').length
    const skipped = checks.filter(c => c.state === 'skip').length

    // 最终 DAG 面板
    const dagHtml = buildChecksDAGHtml({ checks })
    await typeWidgetBlock(write, 'ZC1 检查（完成）', dagHtml)

    write(`\n**[ZC1] 总账检查完成** ✅ ${passed}通过 ⏭${skipped}跳过\n\n`)
    write(`并行DAG 3组9项全部完成。\n\n`)

    write(`---\n\n`)
    write(`## 🎉 月结流程完成\n\n`)

    // 汇总
    if (session.skippedItems.length > 0) {
      write(`**跳过项（${session.skippedItems.length}）：**\n`)
      session.skippedItems.forEach(s => write(`- ${s}\n`))
      write(`\n`)
    }
    if (session.vouchers.length > 0) {
      write(`**生成凭证（${session.vouchers.length}）：**\n`)
      session.vouchers.forEach(v => write(`- ${v.id} ${v.desc} ${v.amt}\n`))
      write(`\n`)
    }

    session.nextAction = undefined
    session.currentPhase = 0 // 完成
    return session
  }

  return session
}
