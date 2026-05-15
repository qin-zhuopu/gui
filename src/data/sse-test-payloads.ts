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

// ── 流式步骤演示：同一个 ROI 计算器，按生成顺序分步发送 ──
// 目标：演示流式生成过程中，收到部分数据时 UI 会被渲染成什么样子

const S = '"' // JSON 字符串内的引号转义用

// 完整的 widget_code，按流式顺序拆分
const cssPart = `<style>.roi{background:#fff;border-radius:12px;padding:24px;font-family:-apple-system,sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.08)}.roi h3{color:#303133;margin:0 0 20px;font-size:18px}.roi label{color:#606266;font-size:14px}.roi input{border:1px solid #dcdfe6;border-radius:4px;padding:6px 12px;margin-left:8px;width:120px;font-size:14px}.roi button{margin-top:16px;padding:10px 28px;background:#409eff;color:#fff;border:none;border-radius:6px;font-size:15px;cursor:pointer}.roi button:hover{background:#66b1ff}.roi #result{margin-top:16px;font-size:22px;color:#67c23a;font-weight:600}</style>`

const htmlPart = `<div class=\\"roi\\"><h3>投资回报计算器</h3><div style=\\"margin:12px 0\\"><label>投资金额(万):</label><input id=\\"amount\\" type=\\"number\\" value=\\"200\\"></div><div style=\\"margin:12px 0\\"><label>预期收益率(%):</label><input id=\\"rate\\" type=\\"number\\" value=\\"15\\"></div><button onclick=\\"calc()\\">计算</button><p id=\\"result\\"></p></div>`

const jsPart = '<' + 'script>function calc(){var a=parseFloat(document.getElementById(\'amount\').value);var r=parseFloat(document.getElementById(\'rate\').value)/100;document.getElementById(\'result\').textContent=\'预计回报: \'+(a*r).toFixed(2)+\' 万元\'}</' + 'script>'

// 完整的 widget_code 拼接（用于最后一步）
const fullCode = cssPart + htmlPart + jsPart

export const incompleteScenarios: Scenario[] = [
  {
    id: 'step1',
    label: '① 围栏开头',
    payload: {
      chunks: [
        '```show-widget\n',
      ],
      interval: 300
    }
  },
  {
    id: 'step2',
    label: '② 部分 JSON（title）',
    payload: {
      chunks: [
        '```show-widget\n',
        '{"title":"ROI 计算器","widget_code":"',
      ],
      interval: 500
    }
  },
  {
    id: 'step3',
    label: '③ + CSS',
    payload: {
      chunks: [
        '```show-widget\n',
        '{"title":"ROI 计算器","widget_code":"' + cssPart,
      ],
      interval: 500
    }
  },
  {
    id: 'step4',
    label: '④ + HTML 结构',
    payload: {
      chunks: [
        '```show-widget\n',
        '{"title":"ROI 计算器","widget_code":"' + cssPart + htmlPart,
      ],
      interval: 500
    }
  },
  {
    id: 'step5',
    label: '⑤ + JS 脚本（可交互）',
    payload: {
      chunks: [
        '```show-widget\n',
        '{"title":"ROI 计算器","widget_code":"' + fullCode + '"}\n```',
      ],
      interval: 500
    }
  },
]
