export interface Scenario {
  id: string
  label: string
  payload: { chunks: string[]; interval: number }
}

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

// 不完整场景：通过多 chunk 分块发送模拟流式生成过程
// 前端在中间状态应能渲染已到达的部分 DOM
export const incompleteScenarios: Scenario[] = [
  {
    id: 'fence-unclosed',
    label: '代码围栏不闭合',
    payload: {
      chunks: [
        '```show-widget\n',
        '{"title":"未闭合围栏","widget_code":"<style>.card{background:#fff;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.1);padding:20px;font-family:sans-serif}.card h3{color:#303133;margin:0 0 12px}.card p{color:#606266;margin:0 0 8px}.card ul{color:#909399;padding-left:20px}</style>',
        '<div class=\\"card\\"><h3>围栏未闭合</h3><p>这段内容的外层围栏没有关闭</p>',
        '<ul><li>项目1</li><li>项目2</li></ul></div>"}\n',
      ],
      interval: 500
    }
  },
  {
    id: 'json-truncated',
    label: 'JSON 截断',
    payload: {
      chunks: [
        '```show-widget\n',
        '{"title":"JSON截断","widget_code":"<style>.panel{background:#fff;border-radius:8px;padding:20px;font-family:sans-serif}.panel h3{color:#e6a23c;border-bottom:2px solid #e6a23c;padding-bottom:8px}.panel table{width:100%;border-collapse:collapse;margin-top:12px}.panel td{padding:8px;border:1px solid #ebeef5;color:#606266}</style>',
        '<div class=\\"panel\\"><h3>JSON不完整</h3><p>大括号没闭合</p>',
        '<table><tr><td>数据1</td></tr><tr><td>数据2</td></tr></table>',
      ],
      interval: 500
    }
  },
  {
    id: 'html-unclosed',
    label: 'HTML 标签不闭合',
    payload: {
      chunks: [
        '```show-widget\n',
        '{"title":"HTML不完整","widget_code":"<style>.wrap{background:#f0f9eb;border-radius:8px;padding:20px;font-family:sans-serif}.wrap h3{color:#67c23a;margin:0 0 12px}.wrap p{color:#606266;line-height:1.8;margin:0 0 8px}</style>',
        '<div class=\\"wrap\\"><h3>标签未闭合</h3><p>段落1</p><p>段落2</p>',
        '<div><span>嵌套但没闭合',
      ],
      interval: 500
    }
  },
  {
    id: 'js-incomplete',
    label: 'JS 脚本截断',
    payload: {
      chunks: [
        '```show-widget\n',
        '{"title":"JS截断","widget_code":"<style>.box{background:#fff;border-left:4px solid #409eff;border-radius:4px;padding:20px;font-family:sans-serif}.box h3{color:#409eff;margin:0 0 12px}.box ul{padding-left:20px;color:#606266}.box li{margin-bottom:6px}</style>',
        '<div class=\\"box\\"><h3>脚本不完整</h3><p>HTML部分正常渲染</p>',
        '<ul><li>数据项A</li><li>数据项B</li></ul></div>',
        '<' + 'script>function broken(',
      ],
      interval: 500
    }
  },
  {
    id: 'css-incomplete',
    label: 'CSS 属性截断',
    payload: {
      chunks: [
        '```show-widget\n',
        '{"title":"CSS截断","widget_code":"<style>.card{background:#fdf6ec;border-radius:8px;padding:20px;font-family:sans-serif}.card h3{color:#e6a23c;margin:0 0 12px}.card p{color:#606266}</style>',
        '<div class=\\"card\\"><h3>CSS不完整</h3>',
        '<p>CSS属性值被截断但已渲染的样式仍然生效</p></div>"}\n```',
      ],
      interval: 500
    }
  },
  {
    id: 'no-fence',
    label: '缺少代码围栏',
    payload: {
      chunks: [
        '这段内容缺少show-widget围栏包裹：\n\n',
        '{"title":"无围栏","widget_code":"<div style=\\"padding:20px;font-family:sans-serif\\"><h3>没有围栏包裹</h3><p>这段JSON没有被show-widget围栏包裹</p></div>"}\n',
      ],
      interval: 400
    }
  },
  {
    id: 'empty-code',
    label: 'widget_code 为空',
    payload: {
      chunks: [
        '```show-widget\n',
        '{"title":"空内容","widget_code":""}\n```',
      ],
      interval: 300
    }
  },
  {
    id: 'mixed-broken',
    label: '文本+截断Widget',
    payload: {
      chunks: [
        '这是报告开头：\n\n',
        '```show-widget\n',
        '{"title":"报告","widget_code":"<style>.report{background:#fff;border-radius:8px;padding:20px;font-family:sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.08)}.report h3{color:#303133;margin:0 0 12px}.report li{color:#606266;margin-bottom:6px}</style>',
        '<div class=\\"report\\"><h3>季度报告</h3><ul><li>收入: 500万</li>',
        '<li>利润: 120万</li>',
      ],
      interval: 400
    }
  }
]
