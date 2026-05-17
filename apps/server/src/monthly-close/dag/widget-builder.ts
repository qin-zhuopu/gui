/**
 * Widget HTML 构建器
 *
 * 根据节点的数据结构（node-schemas.ts 中定义的类型）生成对应的 HTML 片段。
 * 这是 mock 层的实现——真实场景中可能由模板引擎或前端组件替代。
 *
 * 核心原则：输入是结构化数据，输出是 HTML 字符串。不硬编码业务内容。
 */

import type { Z10Data, Z11Data, Z12Data, Z13Data, Z16Data } from './node-schemas'

/** 根据 nodeId 和数据生成 widget HTML */
export function buildWidgetHtml(nodeId: string, data: Record<string, unknown>): string {
  switch (nodeId) {
    case 'Z10': return buildZ10Widget(data as unknown as Z10Data)
    case 'Z11': return buildZ11Widget(data as unknown as Z11Data)
    case 'Z12': return buildZ12Widget(data as unknown as Z12Data)
    case 'Z13': return buildZ13Widget(data as unknown as Z13Data)
    case 'Z16': return buildZ16Widget(data as unknown as Z16Data)
    default: return ''
  }
}

function buildZ10Widget(data: Z10Data): string {
  const checkItems = data.checkpoints.map((cp, i) => {
    const icons = ['📅', '⚖️', '📋', '📎']
    return `<span>${icons[i] || '•'}</span><span>${cp}</span>`
  }).join('')

  return `<div style="font-size:11px;color:#555;line-height:1.8">
  <div style="font-weight:600;margin-bottom:6px">检查要点：</div>
  <div style="display:grid;grid-template-columns:auto 1fr;gap:4px 8px">${checkItems}</div>
  <div style="margin-top:8px;padding:6px 8px;background:#f0f7ff;border-radius:4px;font-size:10px;color:#1565c0">
    💡 本期已录入凭证 <b>${data.voucherCount}</b> 张，金额合计 <b>¥${formatAmount(data.totalAmount)}</b>
  </div>
</div>`
}

function buildZ11Widget(data: Z11Data): string {
  const retryLabel = data.retryCount > 0 ? `（第 ${data.retryCount} 次重试）` : ''
  const headerText = data.retryCount > 0
    ? `⚠️ 重试后仍有异常${retryLabel}：`
    : `⚠️ 发现 ${data.errorCount} 张凭证异常：`

  const rows = data.errors.map(e =>
    `<tr style="background:#fce4ec"><td style="padding:4px 6px;border:1px solid #e8e8e8">${e.voucherId}</td><td style="padding:4px 6px;border:1px solid #e8e8e8;color:#c62828">${e.problem}</td><td style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">${e.amount}</td></tr>`
  ).join('')

  return `<div style="font-size:11px">
  <div style="font-weight:600;color:#c62828;margin-bottom:6px">${headerText}</div>
  <table style="width:100%;border-collapse:collapse;font-size:10px">
    <tr style="background:#f8f9fa"><th style="padding:4px 6px;text-align:left;border:1px solid #e8e8e8">凭证号</th><th style="padding:4px 6px;text-align:left;border:1px solid #e8e8e8">问题</th><th style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">金额</th></tr>
    ${rows}
  </table>
  <div style="margin-top:6px;padding:6px 8px;background:#e3f2fd;border-radius:4px;font-size:10px;color:#1565c0">
    💡 ${data.suggestion}
  </div>
</div>`
}

function buildZ12Widget(data: Z12Data): string {
  const rows = data.items.map(item =>
    `<tr><td style="padding:4px 6px;border:1px solid #e8e8e8">${item.subject}</td><td style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">¥${formatAmount(item.amount)}</td><td style="padding:4px 6px;text-align:center;border:1px solid #e8e8e8;color:#2e7d32">✓ ${item.status}</td></tr>`
  ).join('')

  return `<div style="font-size:11px;color:#555">
  <div style="font-weight:600;margin-bottom:6px">本月计提明细：</div>
  <table style="width:100%;border-collapse:collapse;font-size:10px">
    <tr style="background:#f8f9fa"><th style="padding:4px 6px;text-align:left;border:1px solid #e8e8e8">科目</th><th style="padding:4px 6px;text-align:right;border:1px solid #e8e8e8">金额</th><th style="padding:4px 6px;text-align:center;border:1px solid #e8e8e8">状态</th></tr>
    ${rows}
  </table>
  <div style="margin-top:6px;font-size:10px;color:#888">合计：¥${formatAmount(data.totalAmount)}</div>
</div>`
}

function buildZ13Widget(data: Z13Data): string {
  return `<div style="font-size:11px;color:#555">
  <div style="font-weight:600;margin-bottom:6px">本月折旧摊销：</div>
  <div style="display:flex;gap:12px;margin-bottom:8px">
    <div style="flex:1;padding:8px;background:#f8f9fa;border-radius:4px;text-align:center">
      <div style="font-size:16px;font-weight:700;color:#e8600a">¥${formatAmount(data.depreciation)}</div>
      <div style="font-size:9px;color:#888;margin-top:2px">固定资产折旧</div>
    </div>
    <div style="flex:1;padding:8px;background:#f8f9fa;border-radius:4px;text-align:center">
      <div style="font-size:16px;font-weight:700;color:#1565c0">¥${formatAmount(data.amortization)}</div>
      <div style="font-size:9px;color:#888;margin-top:2px">无形资产摊销</div>
    </div>
  </div>
  <div style="font-size:10px;color:#888">凭证号：${data.voucherIds.join(' / ')}</div>
</div>`
}

function buildZ16Widget(data: Z16Data): string {
  const items = data.completedItems.map(item =>
    `<span style="color:#2e7d32">✓</span><span>${item.name}</span><span style="color:#888;font-size:10px">¥${formatAmount(item.amount)}</span>`
  ).join('')

  return `<div style="font-size:11px;color:#555">
  <div style="font-weight:600;margin-bottom:6px">系统已完成：</div>
  <div style="display:grid;grid-template-columns:auto 1fr auto;gap:4px 8px;margin-bottom:8px">${items}</div>
  <div style="padding:6px 8px;background:#fff8e1;border-radius:4px;font-size:10px;color:#f57f17">
    ⚠️ ${data.pendingCheck}
  </div>
</div>`
}

/** 格式化金额（千分位） */
function formatAmount(amount: number): string {
  return Math.abs(amount).toLocaleString('zh-CN', { minimumFractionDigits: 0 })
}
