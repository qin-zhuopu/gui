/**
 * 阶段① Runner: 记账与审核 (Z10-Z16, 7步串行)
 *
 * 输出结构化 SSE 事件流
 */

import { Observable, Subscriber } from 'rxjs'
import { buildDashboardHtml, buildVoucherHtml, buildDataTableHtml } from './mock-data'

export interface WorkflowEvent {
  type: string
  [key: string]: unknown
}

export interface SessionState {
  companyCode: string
  companyName: string
  taskStates: Record<string, string>
  vouchers: { id: string; desc: string; amt: string }[]
  skippedItems: string[]
  currentPhase: number
  nextAction?: string  // 标记下一步需要做什么
}

/** 辅助: 发事件 */
function emit(sub: Subscriber<WorkflowEvent>, event: WorkflowEvent) {
  sub.next(event)
}

/** 辅助: 延迟 */
function delay(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms))
}

/** 辅助: 构建操作卡片内容 */
function actionCardHtml(taskId: string, taskName: string, taskType: string, desc: string): string {
  return `<div style="font-weight:600">[${taskId}] <span style="color:#e8600a;font-size:8px">${taskType}</span> ${taskName}</div><div style="margin-top:4px;font-size:10px;color:#666">${desc}</div>`
}

/** 生成仪表盘事件 */
function emitDashboard(sub: Subscriber<WorkflowEvent>, session: SessionState) {
  const total = 16 // 阶段1+2 共16个任务
  const done = Object.values(session.taskStates).filter(s => s === 'dn' || s === 'skip').length
  const running = Object.values(session.taskStates).filter(s => s === 'rn').length

  emit(sub, {
    type: 'tab:update',
    tab: {
      id: 'dash',
      label: '📊 全景',
      widget_code: buildDashboardHtml({
        companyName: session.companyName,
        total,
        done,
        running,
        vouchers: session.vouchers,
        skippedItems: session.skippedItems,
      }),
    },
  })
}

/**
 * 运行阶段①
 * @param sub RxJS Subscriber
 * @param session 会话状态
 * @param stopBeforeAction 在哪个任务前停下等待用户操作 (null=不停)
 * @returns 更新后的 session
 */
export async function runPhase1(
  sub: Subscriber<WorkflowEvent>,
  session: SessionState,
  resumeFrom?: string,
): Promise<SessionState> {
  const { companyCode: ec, companyName: en } = session
  const resumeIdx = resumeFrom ? ['Z10', 'Z11', 'Z12', 'Z13', 'Z14', 'Z15', 'Z16'].indexOf(resumeFrom) : -1

  // 阶段分隔
  if (resumeIdx <= 0) {
    emit(sub, { type: 'chat:stage', phase: 1 })
  }

  // ── Z10 记账类业务 (手工) ──
  if (resumeIdx <= 0) {
    session.taskStates['Z10'] = 'rn'
    emit(sub, { type: 'task:state', taskId: 'Z10', state: 'rn' })
    emitDashboard(sub, session)

    emit(sub, { type: 'chat:typing', show: true })
    await delay(300)
    emit(sub, { type: 'chat:typing', show: false })

    session.nextAction = 'Z10'
    emit(sub, {
      type: 'chat:actions',
      taskId: 'Z10',
      content: actionCardHtml('Z10', '记账类业务处理', '手工', '请先完成股份支付、费用预提等记账类业务处理。'),
      actions: [{ id: 'z10ok', label: '已完成', variant: 'primary' }],
    })
    return session // 等待用户操作
  }

  // ── Z11 凭证审核 (LG) ──
  if (resumeIdx <= 1) {
    session.taskStates['Z11'] = 'rn'
    emit(sub, { type: 'task:state', taskId: 'Z11', state: 'rn' })
    emitDashboard(sub, session)

    emit(sub, { type: 'chat:typing', show: true })
    await delay(500)
    emit(sub, { type: 'chat:typing', show: false })

    // 右侧: 凭证审核表格
    emit(sub, {
      type: 'tab:update',
      tab: {
        id: 'z11',
        label: 'Z11 凭证审核',
        widget_code: buildDataTableHtml({
          insight: '🧠 <b>AI诊断：</b>3笔凭证违规。2笔为段值缺失（规则1、3），1笔为科目使用错误（规则10）。<br>建议：<a>查看规则10涉及的锂电事业部费用明细</a>',
          headers: ['法人', '凭证号', '行', '科目段', '部门', '项目', 'OA', '不符合项'],
          rows: [
            [en, `JE-${ec}-04-0312`, '3', '管理费用', '财务部', '（空）', 'OA-001', '<span class="cr">规则1</span>'],
            [en, `JE-${ec}-04-0456`, '1', '销售费用-参展费', '销售事业部', '0', 'OA-015', '<span class="cr">规则3</span>'],
            [en, `JE-${ec}-04-0589`, '2', '6602', '锂电事业部', 'PRJ-001', 'OA-022', '<span class="cr">规则10</span>'],
          ],
          errorRows: [0, 1, 2],
        }),
      },
    })

    emit(sub, {
      type: 'chat:message',
      role: 'ai',
      content: `<b>[Z11]</b> 3笔异常凭证 → 右侧查看详情`,
      html: true,
    })

    session.nextAction = 'Z11'
    emit(sub, {
      type: 'chat:actions',
      taskId: 'Z11',
      content: '请决定处理方式。',
      actions: [
        { id: 'z11s', label: '强制跳过' },
        { id: 'z11f', label: '修复后重试', variant: 'primary' },
      ],
    })
    return session
  }

  // ── Z12 进项核对 (手工) ──
  if (resumeIdx <= 2) {
    session.taskStates['Z12'] = 'rn'
    emit(sub, { type: 'task:state', taskId: 'Z12', state: 'rn' })
    emitDashboard(sub, session)

    emit(sub, { type: 'chat:typing', show: true })
    await delay(250)
    emit(sub, { type: 'chat:typing', show: false })

    session.nextAction = 'Z12'
    emit(sub, {
      type: 'chat:actions',
      taskId: 'Z12',
      content: actionCardHtml('Z12', '进项核对', '手工', '电子税务局下载勾选抵扣进项，用小程序进行核对。'),
      actions: [
        { id: 'z12s', label: '强制跳过' },
        { id: 'z12m', label: '手工处理', variant: 'primary' },
      ],
    })
    return session
  }

  // ── Z13 销项核对 (手工) ──
  if (resumeIdx <= 3) {
    session.taskStates['Z13'] = 'rn'
    emit(sub, { type: 'task:state', taskId: 'Z13', state: 'rn' })
    emitDashboard(sub, session)

    emit(sub, { type: 'chat:typing', show: true })
    await delay(250)
    emit(sub, { type: 'chat:typing', show: false })

    session.nextAction = 'Z13'
    emit(sub, {
      type: 'chat:actions',
      taskId: 'Z13',
      content: actionCardHtml('Z13', '销项核对', '手工', '电子税务局下导出销项发票明细和ERP收入税金核对表进行核对。'),
      actions: [
        { id: 'z13s', label: '强制跳过' },
        { id: 'z13m', label: '手工处理', variant: 'primary' },
      ],
    })
    return session
  }

  // ── Z14 增值税自动结转 (LG 自动) ──
  if (resumeIdx <= 4) {
    session.taskStates['Z14'] = 'rn'
    emit(sub, { type: 'task:state', taskId: 'Z14', state: 'rn' })
    emitDashboard(sub, session)

    emit(sub, { type: 'chat:message', role: 'system', content: '[Z14] 增值税结转...' })
    await delay(600)

    session.vouchers.push({ id: `GL-${ec}-04-VAT-001`, desc: '增值税结转', amt: '¥730,000' })

    // 右侧: 凭证预览
    emit(sub, {
      type: 'tab:update',
      tab: {
        id: 'z14',
        label: 'Z14 凭证',
        widget_code: buildVoucherHtml({
          title: '增值税结转凭证',
          insight: '🧠 折换余额 ¥730,000 > 0，自动触发结转。',
          entries: [
            ['应交税费-转出未交增值税', '¥730,000', ''],
            ['应交税费-未交增值税', '', '¥730,000'],
          ],
        }),
      },
    })

    session.taskStates['Z14'] = 'dn'
    emit(sub, { type: 'task:state', taskId: 'Z14', state: 'dn' })
    emitDashboard(sub, session)

    emit(sub, {
      type: 'chat:message',
      role: 'ai',
      content: `<b>[Z14]</b> 增值税结转完成 ✅ → 右侧查看凭证`,
      html: true,
    })
  }

  // ── Z15 附加税计提 (LG 自动) ──
  if (resumeIdx <= 5) {
    session.taskStates['Z15'] = 'rn'
    emit(sub, { type: 'task:state', taskId: 'Z15', state: 'rn' })
    emitDashboard(sub, session)

    await delay(400)

    session.vouchers.push({ id: `GL-${ec}-04-TAX-002`, desc: '附加税计提', amt: '¥87,600' })

    emit(sub, {
      type: 'tab:update',
      tab: {
        id: 'z15',
        label: 'Z15 凭证',
        widget_code: buildVoucherHtml({
          title: '附加税计提凭证',
          insight: '🧠 未交增值税 ¥730,000，按7%/3%/2%计提。<br>建议：<a>查看上月附加税对比</a>',
          entries: [
            [`${ec}.640301 城建税`, '¥51,100', ''],
            [`${ec}.222105`, '', '¥51,100'],
            [`${ec}.640302 教育附加`, '¥21,900', ''],
            [`${ec}.222106`, '', '¥21,900'],
            [`${ec}.640303 地方教育附加`, '¥14,600', ''],
            [`${ec}.222107`, '', '¥14,600'],
          ],
        }),
      },
    })

    session.taskStates['Z15'] = 'dn'
    emit(sub, { type: 'task:state', taskId: 'Z15', state: 'dn' })
    emitDashboard(sub, session)

    emit(sub, {
      type: 'chat:message',
      role: 'ai',
      content: `<b>[Z15]</b> 附加税计提完成 ✅`,
      html: true,
    })
  }

  // ── Z16 季度印花税 (手工) ──
  if (resumeIdx <= 6) {
    session.taskStates['Z16'] = 'rn'
    emit(sub, { type: 'task:state', taskId: 'Z16', state: 'rn' })
    emitDashboard(sub, session)

    emit(sub, { type: 'chat:typing', show: true })
    await delay(250)
    emit(sub, { type: 'chat:typing', show: false })

    session.nextAction = 'Z16'
    emit(sub, {
      type: 'chat:actions',
      taskId: 'Z16',
      content: actionCardHtml('Z16', '季度印花税', '手工', '按照印花税底稿，计提印花税。'),
      actions: [
        { id: 'z16s', label: '强制跳过' },
        { id: 'z16m', label: '手工处理', variant: 'primary' },
      ],
    })
    return session
  }

  // 阶段①完成
  session.nextAction = undefined
  return session
}

/**
 * 处理阶段①的用户操作
 * 根据当前 nextAction 和 actionId 更新状态，然后继续运行
 */
export async function handlePhase1Action(
  sub: Subscriber<WorkflowEvent>,
  session: SessionState,
  actionId: string,
): Promise<SessionState> {
  const na = session.nextAction

  if (na === 'Z10') {
    session.taskStates['Z10'] = 'dn'
    emit(sub, { type: 'task:state', taskId: 'Z10', state: 'dn' })
    emitDashboard(sub, session)
    // 继续 Z11
    return runPhase1(sub, session, 'Z11')
  }

  if (na === 'Z11') {
    if (actionId === 'z11f') {
      // 修复后重试 → 通过
      emit(sub, { type: 'chat:typing', show: true })
      await delay(400)
      emit(sub, { type: 'chat:typing', show: false })
      emit(sub, {
        type: 'chat:message',
        role: 'ai',
        content: '[Z11] 重新校验通过 ✅',
      })
    } else {
      // 强制跳过
      session.skippedItems.push('Z11 凭证审核3笔违规')
      emit(sub, {
        type: 'chat:message',
        role: 'ai',
        content: '[Z11] 已强制跳过 ⚠️',
      })
    }
    session.taskStates['Z11'] = 'dn'
    emit(sub, { type: 'task:state', taskId: 'Z11', state: 'dn' })
    emitDashboard(sub, session)
    return runPhase1(sub, session, 'Z12')
  }

  if (na === 'Z12') {
    session.taskStates['Z12'] = 'dn'
    emit(sub, { type: 'task:state', taskId: 'Z12', state: 'dn' })
    emitDashboard(sub, session)
    return runPhase1(sub, session, 'Z13')
  }

  if (na === 'Z13') {
    session.taskStates['Z13'] = 'dn'
    emit(sub, { type: 'task:state', taskId: 'Z13', state: 'dn' })
    emitDashboard(sub, session)
    return runPhase1(sub, session, 'Z14')
  }

  if (na === 'Z16') {
    session.taskStates['Z16'] = 'dn'
    emit(sub, { type: 'task:state', taskId: 'Z16', state: 'dn' })
    emitDashboard(sub, session)
    // 阶段①完成，nextAction 清空，由 service 决定是否继续阶段②
    session.nextAction = undefined
    return session
  }

  return session
}
