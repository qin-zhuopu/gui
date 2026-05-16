/**
 * 月结 DAG 聊天渲染器
 *
 * 职责：将业务数据转换为纯 Markdown 字符串。
 * 不涉及 SSE、HTTP、流式输出 — 那是 sse/markdown-stream 的事。
 *
 * 所有方法返回 string（Markdown），调用方用 streamMarkdown(res, markdown) 输出。
 */

import type { NodeNotify } from '../../workflow/types'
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
  md += '| 公司 | 编码 | 状态 |\n|------|------|------|\n'
  for (const s of summaries) {
    md += `| ${s.companyName} | ${s.companyCode} | 待处理 |\n`
  }
  md += '\n输入公司编码开始处理。'
  return md
}

/** 启动公司月结的回复 */
export function renderStart(companyCode: string): string {
  const company = COMPANIES.find(c => c.code === companyCode)
  if (!company) return `未找到公司编码 ${companyCode}，请确认后重试。`
  return `好的，正在启动 **${company.name}** 的月结流程。`
}

/** 节点通知（pending_human）的渲染 */
export function renderNotify(notify: NodeNotify & { companyCode: string }): string {
  const { nodeId, nodeName, taskType, options, data } = notify

  let md = `**[${nodeId}] ${nodeName}** 需要您确认。`
  if (data?.error) {
    md += `\n\n⚠️ ${data.error}`
  }
  if (data?.instruction) {
    md += `\n\n${data.instruction}`
  }

  // 操作按钮用 show-widget 渲染
  const buttons: string[] = []
  if (options.approve) {
    buttons.push(buildButton(`approve:${notify.companyCode}:${nodeId}`, options.approve.label, true))
  }
  if (options.retry) {
    buttons.push(buildButton(`retry:${notify.companyCode}:${nodeId}`, options.retry.label, false))
  }
  if (options.skip) {
    buttons.push(buildButton(`skip:${notify.companyCode}:${nodeId}`, options.skip.label, false, true))
  }

  const widgetHtml = `<div style="display:flex;gap:8px;padding:8px;flex-wrap:wrap">${buttons.join('')}</div>`
  const widgetJson = JSON.stringify({ title: '', widget_code: widgetHtml })
  md += `\n\n\`\`\`show-widget\n${widgetJson}\n\`\`\`\n`

  return md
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
  const widgetHtml = `<div style="display:flex;gap:8px;padding:8px"><button style="padding:8px 16px;background:#e8600a;color:#fff;border:none;border-radius:18px;cursor:pointer;font-size:12px" onclick="parent.postMessage({type:'action',actionId:'init'},'*')">初始化月结任务</button></div>`
  const widgetJson = JSON.stringify({ title: '', widget_code: widgetHtml })
  return `请先初始化月结任务。\n\n\`\`\`show-widget\n${widgetJson}\n\`\`\`\n`
}

// ─── 内部辅助 ───

function buildButton(actionId: string, label: string, primary: boolean, danger = false): string {
  let style: string
  if (primary) {
    style = 'padding:6px 14px;background:#e8600a;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px'
  } else if (danger) {
    style = 'padding:6px 14px;border:1px solid #c62828;color:#c62828;background:#fff;border-radius:4px;cursor:pointer;font-size:12px'
  } else {
    style = 'padding:6px 14px;border:1px solid #d0d0d0;background:#fff;border-radius:4px;cursor:pointer;font-size:12px'
  }
  return `<button style="${style}" onclick="parent.postMessage({type:'action',actionId:'${actionId}'},'*')">${label}</button>`
}
