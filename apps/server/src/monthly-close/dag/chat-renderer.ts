/**
 * 月结 DAG 聊天渲染器
 *
 * 职责：将业务数据转换为纯 Markdown 字符串。
 * 不涉及 SSE、HTTP、流式输出 — 那是 sse/markdown-stream 的事。
 *
 * 所有方法返回 string（Markdown），调用方用 streamMarkdown(res, markdown) 输出。
 */

import { COMPANIES } from './task-definition'

interface CompanyTaskSummary {
  companyCode: string
  companyName: string
  nodeCount: number
  pendingHumanNodes: string[]
  completedNodes: number
  skippedNodes: number
}

/** 初始化成功后的回复 */
export function renderInit(summaries: CompanyTaskSummary[]): string {
  let md = `月结任务已初始化。当前 ${summaries.length} 家公司待处理：\n\n`

  // 公司列表用 show-widget 渲染为可点击的卡片
  const rows = summaries.map(s => {
    return `<div style="display:flex;align-items:center;padding:10px 12px;border:1px solid #e8e8e8;border-radius:8px;margin-bottom:6px;cursor:pointer;transition:all 0.15s" onmouseover="this.style.borderColor='#e8600a';this.style.boxShadow='0 2px 8px rgba(232,96,10,0.1)'" onmouseout="this.style.borderColor='#e8e8e8';this.style.boxShadow='none'" onclick="parent.postMessage({type:'action',actionId:'start-company-${s.companyCode}'},'*')"><div style="flex:1"><div style="font-weight:500;font-size:13px;color:#333">${s.companyName}</div><div style="font-size:11px;color:#999;margin-top:2px">编码：${s.companyCode} · ${s.nodeCount} 个节点</div></div><div style="padding:4px 12px;background:#e8600a;color:#fff;border-radius:4px;font-size:11px">开始月结</div></div>`
  }).join('')

  const widgetHtml = `<div style="padding:4px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif">${rows}</div>`
  const widgetJson = JSON.stringify({ title: '月结待办', widget_code: widgetHtml })
  md += `\`\`\`show-widget\n${widgetJson}\n\`\`\`\n`

  return md
}

/** 启动公司月结的回复 */
export function renderStart(companyCode: string): string {
  const company = COMPANIES.find(c => c.code === companyCode)
  if (!company) return `未找到公司编码 ${companyCode}，请确认后重试。`
  return `好的，正在启动 **${company.name}** 的月结流程。`
}

/** 业务层通知类型（从 dag-service 的 onNotify 映射而来） */
interface MonthlyCloseNotify {
  taskId: string
  nodeId: string
  nodeName: string
  state: string
  taskType: string
  options: {
    approve: { label: string }
    skip: { label: string }
    retry?: { label: string }
  }
  data: Record<string, unknown>
  companyCode: string
}

/** 节点通知（pending_human）的渲染 */
export function renderNotify(notify: MonthlyCloseNotify): string {
  const { nodeId, nodeName, taskType, options, data } = notify
  const companyCode = notify.companyCode

  // 构建决策卡片 HTML
  const cardHtml = buildDecisionCard({
    nodeId,
    nodeName,
    taskType,
    companyCode,
    instruction: data?.instruction as string | undefined,
    error: data?.error as string | undefined,
    retryCount: data?.retryCount as number | undefined,
    widgetHtml: data?.widgetHtml as string | undefined,
    options,
  })

  const widgetJson = JSON.stringify({ title: '', widget_code: cardHtml })
  return `\`\`\`show-widget\n${widgetJson}\n\`\`\`\n`
}

/** 节点自动完成的渲染 */
export function renderNodeDone(nodeId: string, name: string): string {
  return `✅ **[${nodeId}]** ${name} 已完成\n`
}

/** 流程完成的渲染 */
export function renderComplete(companyCode: string, nodeCount: number, skippedCount: number): string {
  const company = COMPANIES.find(c => c.code === companyCode)
  const name = company?.name || companyCode
  return `\n🎉 **${name} (${companyCode}) 月结流程已全部完成**，共 ${nodeCount} 个节点，其中 ${skippedCount} 个跳过。\n\n如需继续，请处理下一家公司。`
}

/** 重置成功的回复 */
export function renderReset(): string {
  return '任务已重置。所有公司的月结流程已恢复到初始状态。'
}

/** 欢迎消息 */
export function renderWelcome(): string {
  return '您好！我是总账月结助手。请输入"待办"查看月结任务，或输入公司编码（如 C001）开始处理。'
}

/** 未初始化提示 */
export function renderNotInitialized(): string {
  const widgetHtml = `<div style="display:flex;gap:8px;padding:8px">${buildSimpleButton('init', '初始化月结任务', true)}</div>`
  const widgetJson = JSON.stringify({ title: '', widget_code: widgetHtml })
  return `请先初始化月结任务。\n\n\`\`\`show-widget\n${widgetJson}\n\`\`\`\n`
}

// ─── 内部辅助 ───

interface DecisionCardParams {
  nodeId: string
  nodeName: string
  taskType: string
  companyCode: string
  instruction?: string
  error?: string
  retryCount?: number
  widgetHtml?: string
  options: {
    approve: { label: string }
    skip: { label: string }
    retry?: { label: string }
  }
}

/** 构建决策卡片 HTML（数据区 + 备注输入 + 操作按钮） */
function buildDecisionCard(params: DecisionCardParams): string {
  const { nodeId, nodeName, taskType, companyCode, instruction, error, retryCount, options, widgetHtml } = params

  // 状态标签
  const statusTag = error
    ? '<span style="background:#fce4ec;color:#c62828;font-size:10px;padding:2px 6px;border-radius:3px;margin-left:8px">异常</span>'
    : '<span style="background:#e8f5e9;color:#2e7d32;font-size:10px;padding:2px 6px;border-radius:3px;margin-left:8px">待确认</span>'

  // 数据区：优先使用节点自带的 widgetHtml（动态渲染），否则 fallback
  let bodyHtml: string
  if (widgetHtml) {
    bodyHtml = widgetHtml
  } else if (error) {
    const retryLabel = retryCount ? `（第 ${retryCount} 次重试）` : ''
    bodyHtml = `<div style="background:#fff5f5;border:1px solid #ffcdd2;border-radius:4px;padding:8px;font-size:11px;color:#c62828">⚠️ ${error}${retryLabel}</div>`
  } else if (instruction) {
    bodyHtml = `<div style="font-size:11px;color:#555;line-height:1.6">${instruction}</div>`
  } else {
    bodyHtml = '<div style="font-size:11px;color:#888">请确认并完成此步骤。</div>'
  }

  // 按钮
  const buttons: string[] = []
  if (options.approve) {
    buttons.push(buildActionButton(options.approve.label, 'approve', true, false))
  }
  if (options.retry) {
    buttons.push(buildActionButton(options.retry.label, 'retry', false, false))
  }
  if (options.skip) {
    buttons.push(buildActionButton(options.skip.label, 'skip', false, true))
  }

  // 分割 script 标签避免解析问题
  const scriptClose = '</scr' + 'ipt>'

  return `<div style="border:1px solid #e8e8e8;border-radius:8px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif">
  <div style="padding:10px 12px;border-bottom:1px solid #f0f0f0;display:flex;align-items:center">
    <span style="background:#e8600a;color:#fff;font-size:10px;padding:2px 6px;border-radius:3px;font-weight:600">${nodeId}</span>
    <span style="font-size:13px;font-weight:500;margin-left:8px;color:#333">${nodeName}</span>
    ${statusTag}
  </div>
  <div style="padding:10px 12px">
    ${bodyHtml}
  </div>
  <div style="padding:10px 12px;border-top:1px solid #f0f0f0;background:#fafafa">
    <input type="text" id="remark-${nodeId}" placeholder="备注（选填）" style="width:100%;padding:6px 10px;border:1px solid #e0e0e0;border-radius:4px;font-size:11px;margin-bottom:8px;outline:none;box-sizing:border-box" onfocus="this.style.borderColor='#e8600a'" onblur="this.style.borderColor='#e0e0e0'" />
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      ${buttons.join('')}
    </div>
  </div>
</div>
<script>
function submitDecision(decision) {
  var remark = document.getElementById('remark-${nodeId}').value || '';
  parent.postMessage({type:'action', actionId: decision + ':${companyCode}:${nodeId}', remark: remark}, '*');
}
${scriptClose}`
}

/** 构建单个操作按钮 */
function buildActionButton(label: string, decision: string, primary: boolean, danger: boolean): string {
  let style: string
  if (primary) {
    style = 'padding:6px 14px;background:#e8600a;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px'
  } else if (danger) {
    style = 'padding:6px 14px;border:1px solid #c62828;color:#c62828;background:#fff;border-radius:4px;cursor:pointer;font-size:12px'
  } else {
    style = 'padding:6px 14px;border:1px solid #d0d0d0;background:#fff;border-radius:4px;cursor:pointer;font-size:12px'
  }
  return `<button style="${style}" onclick="submitDecision('${decision}')">${label}</button>`
}

/** 构建简单按钮（用于未初始化提示等非决策场景） */
function buildSimpleButton(actionId: string, label: string, primary: boolean): string {
  const style = primary
    ? 'padding:8px 16px;background:#e8600a;color:#fff;border:none;border-radius:18px;cursor:pointer;font-size:12px'
    : 'padding:8px 16px;background:#fff;border:1px solid #e0e0e0;border-radius:18px;cursor:pointer;font-size:12px'
  return `<button style="${style}" onclick="parent.postMessage({type:'action',actionId:'${actionId}'},'*')">${label}</button>`
}
