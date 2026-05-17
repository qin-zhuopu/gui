/**
 * 月结模拟数据生成器
 * 生成右侧面板的 HTML 内容
 */

/** 生成通用 CSS (内联到 HTML) */
function baseStyles(): string {
  return `
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', sans-serif; font-size: 12px; color: #333; }
  :root { --o: #e8600a; --od: #c44d00; --ol: #fff5ef; --g: #2e7d32; --gl: #e8f5e9; --r: #c62828; --rl: #fce4ec; --b: #1565c0; --bl: #e3f2fd; --p: #6a1b9a; --gr: #888; --bd: #e8e8e8; }
  .ai-ins { background: var(--bl); border: 1px solid #bbdefb; border-radius: 5px; padding: 7px 9px; margin-bottom: 8px; font-size: 10px; color: var(--b); display: flex; gap: 5px; }
  .ai-ins .ic { font-size: 13px; flex-shrink: 0; }
  .ai-ins a { color: var(--o); cursor: pointer; text-decoration: underline; }
  .dtbl { width: 100%; border-collapse: collapse; font-size: 9px; margin: 4px 0; }
  .dtbl th { background: #f8f9fa; padding: 4px 5px; text-align: left; border: 1px solid var(--bd); color: #666; font-weight: 500; position: sticky; top: 0; }
  .dtbl td { padding: 4px 5px; border: 1px solid var(--bd); }
  .dtbl tr.err td { background: var(--rl); }
  .dtbl tr:hover td { background: #f9f9f9; }
  .cr { color: var(--r); font-weight: 600; }
  .cg { color: var(--g); }
  .vp { background: #fff; border: 1px solid var(--bd); border-radius: 5px; overflow: hidden; margin: 6px 0; }
  .vp .vh { background: #f8f9fa; padding: 5px 8px; font-size: 10px; font-weight: 600; border-bottom: 1px solid var(--bd); }
  .vp .vb { padding: 6px 8px; }
  .vp .vr { display: flex; font-size: 10px; padding: 2px 0; border-bottom: 1px solid #f5f5f5; }
  .vr .va { flex: 1; color: #444; }
  .vr .vd { width: 70px; text-align: right; color: var(--o); }
  .vr .vc { width: 70px; text-align: right; color: var(--b); }
  .prog-lg { background: #f0f0f0; border-radius: 3px; height: 6px; overflow: hidden; margin: 4px 0; }
  .prog-lg .pf { height: 100%; background: linear-gradient(90deg, var(--o), #ff8f00); border-radius: 3px; transition: width 0.4s; }
  .ds-row { display: flex; gap: 8px; margin-bottom: 6px; }
  .ds { text-align: center; flex: 1; }
  .ds .n { font-size: 18px; font-weight: 700; color: var(--o); }
  .ds .d { font-size: 8px; color: var(--gr); }
  .warn-badge { background: var(--rl); color: var(--r); font-size: 9px; padding: 2px 6px; border-radius: 8px; display: inline-block; margin: 2px 0; }
  .dash { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .dc { background: #fff; border: 1px solid var(--bd); border-radius: 6px; padding: 10px; }
  .dc h4 { font-size: 10px; color: var(--gr); margin-bottom: 6px; }
</style>`
}

/** 生成仪表盘 HTML */
export function buildDashboardHtml(data: {
  companyName: string
  total: number
  done: number
  running: number
  vouchers: { id: string; desc: string; amt: string }[]
  skippedItems: string[]
}): string {
  const waiting = data.total - data.done - data.running
  const pct = Math.round((data.done / data.total) * 100)

  let h = baseStyles()
  h += `<div class="dash">`

  // 进度卡片
  h += `<div class="dc" style="grid-column:1/3"><h4>月结进度 · ${data.companyName}</h4>`
  h += `<div class="ds-row">`
  h += `<div class="ds"><div class="n">${data.done}</div><div class="d">已完成</div></div>`
  h += `<div class="ds"><div class="n" style="color:var(--o)">${data.running}</div><div class="d">执行中</div></div>`
  h += `<div class="ds"><div class="n" style="color:var(--gr)">${waiting}</div><div class="d">等待</div></div>`
  h += `<div class="ds"><div class="n">${data.total}</div><div class="d">总任务</div></div>`
  h += `</div>`
  h += `<div class="prog-lg"><div class="pf" style="width:${pct}%"></div></div>`
  h += `</div>`

  // 凭证统计
  h += `<div class="dc"><h4>凭证统计</h4>`
  h += `<div class="ds"><div class="n">${data.vouchers.length}</div><div class="d">已生成凭证</div></div>`
  if (data.vouchers.length > 0) {
    h += `<div style="font-size:9px;color:#666;margin-top:4px">`
    data.vouchers.forEach(v => { h += `${v.id} ${v.desc}<br>` })
    h += `</div>`
  }
  h += `</div>`

  // 异常跟踪
  h += `<div class="dc"><h4>异常跟踪</h4>`
  if (data.skippedItems.length > 0) {
    h += `<div class="warn-badge">${data.skippedItems.length} 项已跳过</div>`
    h += `<div style="font-size:9px;color:#666;margin-top:4px">`
    data.skippedItems.forEach(s => { h += `${s}<br>` })
    h += `</div>`
  } else {
    h += `<div style="font-size:10px;color:var(--g)">暂无异常 ✅</div>`
  }
  h += `</div>`

  h += `</div>`
  return h
}

/** 生成凭证预览 HTML */
export function buildVoucherHtml(data: {
  title: string
  insight?: string
  entries: [string, string?, string?][]
}): string {
  let h = baseStyles()
  if (data.insight) {
    h += `<div class="ai-ins"><div class="ic">🧠</div><div>${data.insight}</div></div>`
  }
  h += `<div class="vp"><div class="vh">${data.title}</div><div class="vb">`
  h += `<div class="vr" style="font-weight:600;border-bottom:2px solid var(--bd)">`
  h += `<div class="va">科目</div><div class="vd">借方</div><div class="vc">贷方</div></div>`
  data.entries.forEach(e => {
    h += `<div class="vr"><div class="va">${e[0]}</div><div class="vd">${e[1] || ''}</div><div class="vc">${e[2] || ''}</div></div>`
  })
  h += `</div></div>`
  return h
}

/** 生成数据表格 HTML */
export function buildDataTableHtml(data: {
  title?: string
  insight?: string
  headers: string[]
  rows: string[][]
  errorRows?: number[]
}): string {
  let h = baseStyles()
  if (data.insight) {
    h += `<div class="ai-ins"><div class="ic">🧠</div><div>${data.insight}</div></div>`
  }
  h += `<table class="dtbl"><tr>`
  data.headers.forEach(hd => { h += `<th>${hd}</th>` })
  h += `</tr>`
  data.rows.forEach((r, i) => {
    const cls = data.errorRows?.includes(i) ? ' class="err"' : ''
    h += `<tr${cls}>`
    r.forEach(c => { h += `<td>${c}</td>` })
    h += `</tr>`
  })
  h += `</table>`
  return h
}

/** 生成并行 DAG 检查面板 HTML */
export function buildChecksDAGHtml(data: {
  checks: {
    id: string
    name: string
    group: 'A' | 'B' | 'C'
    state: 'wt' | 'rn' | 'dn' | 'err' | 'skip'
    result: string
    detail?: string
  }[]
}): string {
  const done = data.checks.filter(c => c.state === 'dn' || c.state === 'skip').length
  const pct = Math.round((done / 9) * 100)

  let h = baseStyles()
  h += `<div class="ai-ins"><div class="ic">🧠</div><div>并行DAG：Group A（5项独立）→ B（2项库存）→ C（2项接收）。同组并行，异常暂停等待决策。</div></div>`
  h += `<div style="font-size:10px;font-weight:600;margin-bottom:4px">进度 ${done}/9（${pct}%）</div>`
  h += `<div class="prog-lg"><div class="pf" style="width:${pct}%"></div></div>`

  const groups: { id: 'A' | 'B' | 'C'; label: string; color: string; dep?: string }[] = [
    { id: 'A', label: 'Group A · 并行（5项独立检查）', color: 'var(--o)' },
    { id: 'B', label: 'Group B · 并行（库存检查）', color: 'var(--b)', dep: 'A' },
    { id: 'C', label: 'Group C · 并行（接收检查）', color: 'var(--p)', dep: 'B' },
  ]

  groups.forEach((g, gi) => {
    const items = data.checks.filter(c => c.group === g.id)
    const gDone = items.every(c => c.state === 'dn' || c.state === 'skip')
    const gRun = items.some(c => c.state === 'rn' || c.state === 'err')
    const gIcon = gDone ? '✅' : gRun ? '⚡' : '⏳'

    h += `<div style="margin:6px 0 2px;padding:4px 8px;background:${gRun ? 'var(--ol)' : '#f8f9fa'};border-radius:4px;border-left:3px solid ${g.color}">`
    h += `<div style="font-size:9px;font-weight:600;color:${g.color}">${gIcon} ${g.label}${gi > 0 ? ' （依赖 Group ' + g.dep + ' 完成）' : ''}</div></div>`

    items.forEach(c => {
      const icon = c.state === 'dn' ? '✅' : c.state === 'err' ? '⚠️' : c.state === 'skip' ? '⏭' : c.state === 'rn' ? '◉' : '○'
      const bg = c.state === 'err' ? ' background:var(--rl);border-radius:4px;padding:3px 5px;margin:1px 0;' : ''
      h += `<div style="display:flex;gap:5px;padding:2px 0 2px 12px;font-size:10px;align-items:center;${bg}">`
      h += `<span style="width:14px;text-align:center;flex-shrink:0">${icon}</span>`
      h += `<span style="flex:1">${c.id} ${c.name}</span>`
      h += `<span style="color:var(--gr);font-size:9px;flex-shrink:0">${c.result}</span>`
      h += `</div>`
      if (c.detail) h += c.detail
    })
  })

  h += `<div style="text-align:center;margin:8px 0;font-size:9px;color:var(--gr)">`
  h += `<span style="color:var(--o)">■ A(5项并行)</span> → <span style="color:var(--b)">■ B(2项并行)</span> → <span style="color:var(--p)">■ C(2项并行)</span>`
  h += `</div>`

  return h
}

/** 生成检查项的 detail HTML (内联表格) */
export function buildCheckDetailHtml(data: {
  insight?: string
  headers: string[]
  rows: string[][]
  errorRows?: number[]
}): string {
  let h = `<div style="margin:4px 0 6px 19px;border-left:2px solid var(--o);padding-left:8px">`
  if (data.insight) {
    h += `<div style="background:var(--bl);border:1px solid #bbdefb;border-radius:4px;padding:5px 7px;margin-bottom:4px;font-size:9px;color:var(--b)">🧠 ${data.insight}</div>`
  }
  h += `<table class="dtbl"><tr>`
  data.headers.forEach(hd => { h += `<th>${hd}</th>` })
  h += `</tr>`
  data.rows.forEach((r, i) => {
    const cls = data.errorRows?.includes(i) ? ' class="err"' : ''
    h += `<tr${cls}>`
    r.forEach(c => { h += `<td>${c}</td>` })
    h += `</tr>`
  })
  h += `</table></div>`
  return h
}
