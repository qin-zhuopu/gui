export interface Scenario {
  id: string
  label: string
  payload: { chunks: string[]; interval: number }
}

// ── 完整场景（一次性发送）──

export const completeScenarios: Scenario[] = [
  {
    id: 'chart',
    label: '完整图表 Widget',
    payload: {
      chunks: [
        '```show-widget\n{"title":"销售图表","widget_code":"<div style=\\"padding:20px;font-family:sans-serif\\"><h3>月度销售额</h3><canvas id=\\"salesChart\\" width=\\"400\\" height=\\"200\\"></canvas>' + '<' + 'script src=\\"https://cdn.jsdelivr.net/npm/chart.js\\"></' + 'script><' + 'script>new Chart(document.getElementById(\'salesChart\'),{type:\'bar\',data:{labels:[\'1月\',\'2月\',\'3月\',\'4月\',\'5月\',\'6月\'],datasets:[{label:\'销售额\',data:[120,190,300,250,220,310],backgroundColor:\'rgba(54,162,235,0.6)\'}]}})</' + 'script></div>"}\n```',
      ],
      interval: 500
    }
  },
  {
    id: 'table',
    label: '完整表格 Widget',
    payload: {
      chunks: [
        '```show-widget\n{"title":"用户列表","widget_code":"<div style=\\"padding:20px;font-family:sans-serif\\"><h3>用户列表</h3><table style=\\"width:100%;border-collapse:collapse\\"><tr style=\\"background:#409eff;color:white\\"><th style=\\"padding:8px;text-align:left\\">姓名</th><th style=\\"padding:8px;text-align:left\\">年龄</th><th style=\\"padding:8px;text-align:left\\">城市</th></tr><tr style=\\"border-bottom:1px solid #eee\\"><td style=\\"padding:8px\\">张三</td><td style=\\"padding:8px\\">28</td><td style=\\"padding:8px\\">北京</td></tr><tr style=\\"border-bottom:1px solid #eee\\"><td style=\\"padding:8px\\">李四</td><td style=\\"padding:8px\\">32</td><td style=\\"padding:8px\\">上海</td></tr><tr><td style=\\"padding:8px\\">王五</td><td style=\\"padding:8px\\">25</td><td style=\\"padding:8px\\">深圳</td></tr></table></div>"}\n```',
      ],
      interval: 500
    }
  },
  {
    id: 'calculator',
    label: '完整计算器 Widget',
    payload: {
      chunks: [
        '```show-widget\n{"title":"ROI 计算器","widget_code":"<div style=\\"padding:20px;font-family:sans-serif\\"><h3>投资回报计算器</h3><div style=\\"margin:10px 0\\"><label>投资金额(万):</label><input id=\\"amount\\" type=\\"number\\" value=\\"100\\" style=\\"margin-left:8px;padding:4px\\"></div><div style=\\"margin:10px 0\\"><label>预期收益率(%):</label><input id=\\"rate\\" type=\\"number\\" value=\\"15\\" style=\\"margin-left:8px;padding:4px\\"></div><button onclick=\\"calc()\\" style=\\"padding:8px 16px;background:#409eff;color:white;border:none;border-radius:4px;cursor:pointer\\">计算</button><p id=\\"result\\" style=\\"margin-top:12px;font-size:18px;color:#67c23a\\"></p>' + '<' + 'script>function calc(){var a=parseFloat(document.getElementById(\'amount\').value);var r=parseFloat(document.getElementById(\'rate\').value)/100;var roi=(a*r).toFixed(2);document.getElementById(\'result\').textContent=\'预计回报: \'+roi+\' 万元\'}</' + 'script></div>"}\n```',
      ],
      interval: 500
    }
  },
  {
    id: 'mixed',
    label: '文本+Widget 混合',
    payload: {
      chunks: [
        '以下是生成的销售数据报告：\n\n',
        '```show-widget\n{"title":"销售概览","widget_code":"<div style=\\"padding:20px;font-family:sans-serif\\"><h3>Q1 销售概览</h3><p>总销售额: <strong>1,120万</strong></p><p>同比增长: <strong style=\\"color:#67c23a\\">+15.3%</strong></p></div>"}\n```\n\n',
        '以上是本季度销售数据总结。'
      ],
      interval: 400
    }
  },
  {
    id: 'multi-widget',
    label: '多个 Widget 连续',
    payload: {
      chunks: [
        '```show-widget\n{"title":"指标卡片1","widget_code":"<div style=\\"padding:20px;font-family:sans-serif;background:#f0f9eb;border-radius:8px;text-align:center\\"><h3>日活用户</h3><p style=\\"font-size:32px;color:#67c23a\\">12,345</p></div>"}\n```\n\n',
        '```show-widget\n{"title":"指标卡片2","widget_code":"<div style=\\"padding:20px;font-family:sans-serif;background:#fdf6ec;border-radius:8px;text-align:center\\"><h3>月收入</h3><p style=\\"font-size:32px;color:#e6a23c\\">¥890万</p></div>"}\n```',
      ],
      interval: 400
    }
  }
]

// ── 流式步骤演示：同一个 ROI 计算器，按生成顺序分步追加 ──
// 目标：演示流式生成过程中，收到部分数据时 UI 会被渲染成什么样子
// 每步点击后，从 steps[0] 到 steps[N-1] 逐字符追加到 streamContent

export interface StreamingStep {
  id: string
  label: string
  description: string
}

const cssPart = `<style>.roi{background:#fff;border-radius:12px;padding:24px;font-family:-apple-system,sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.08)}.roi h3{color:#303133;margin:0 0 20px;font-size:18px}.roi label{color:#606266;font-size:14px}.roi input{border:1px solid #dcdfe6;border-radius:4px;padding:6px 12px;margin-left:8px;width:120px;font-size:14px}.roi button{margin-top:16px;padding:10px 28px;background:#409eff;color:#fff;border:none;border-radius:6px;font-size:15px;cursor:pointer}.roi button:hover{background:#66b1ff}.roi #result{margin-top:16px;font-size:22px;color:#67c23a;font-weight:600}</style>`

const htmlPart = `<div class=\\"roi\\"><h3>投资回报计算器</h3><div style=\\"margin:12px 0\\"><label>投资金额(万):</label><input id=\\"amount\\" type=\\"number\\" value=\\"200\\"></div><div style=\\"margin:12px 0\\"><label>预期收益率(%):</label><input id=\\"rate\\" type=\\"number\\" value=\\"15\\"></div><button onclick=\\"calc()\\">计算</button><p id=\\"result\\"></p></div>`

const jsPart = '<' + 'script>function calc(){var a=parseFloat(document.getElementById(\'amount\').value);var r=parseFloat(document.getElementById(\'rate\').value)/100;document.getElementById(\'result\').textContent=\'预计回报: \'+(a*r).toFixed(2)+\' 万元\'}</' + 'script>'

// 按流式生成顺序拆分
// 每个元素是一段内容，点击步骤 N 时会拼接 steps[0..N-1]
export const streamingSteps = [
  // 步骤 1：markdown 说明 + 围栏开头
  '根据您的需求，我来创建一个投资回报计算器。\n\n```show-widget\n',
  // 步骤 2：部分 JSON（到 title 为止，widget_code 未闭合）
  '{"title":"ROI 计算器","widget_code":"',
  // 步骤 3：CSS 全部输出，HTML 截断（有完整 h3 和一个输入框，第二个输入框写到一半）
  cssPart + `<div class=\\"roi\\"><h3>投资回报计算器</h3><div style=\\"margin:12px 0\\"><label>投资金额(万):</label><input id=\\"amount\\" type=\\"number\\" value=\\"200\\"></div><div style=\\"margin:12px 0\\"><label>预期收益率`,
  // 步骤 4：HTML 完整
  htmlPart,
  // 步骤 5：JS + JSON 闭合 + 围栏闭合
  jsPart + '"}\n```',
]

export const stepLabels: StreamingStep[] = [
  { id: 'step1', label: '1. Markdown + 围栏开头', description: 'AI 输出说明文字，然后开始 show-widget 代码块' },
  { id: 'step2', label: '2. 部分 JSON（title）', description: 'JSON 开始，title 已有但 widget_code 值还没出来' },
  { id: 'step3', label: '3. CSS 完成 + HTML 截断', description: '标题和第一个输入框完整，第二个输入框写到一半截断' },
  { id: 'step4', label: '4. HTML 完成（无 JS）', description: '表单控件全部可见，但没有交互逻辑' },
  { id: 'step5', label: '5. JS + 闭合（可交互）', description: '脚本注入，JSON 和围栏闭合，widget 完整可用' },
]
