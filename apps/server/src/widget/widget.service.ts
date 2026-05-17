import { Injectable } from '@nestjs/common'
import { Observable } from 'rxjs'
import { Readable } from 'stream'

// Widget 模板类型
interface WidgetTemplate {
  title: string
  widgetCode: string
  description: string
}

@Injectable()
export class WidgetService {
  private widgetTemplates: Record<string, WidgetTemplate> = {
    chart: {
      title: '销售数据图表',
      description: '展示最近7天的销售趋势',
      widgetCode: `
<div class="chart-container">
  <canvas id="salesChart"></canvas>
</div>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
<script>
  const ctx = document.getElementById('salesChart').getContext('2d');
  new Chart(ctx, {
    type: 'line',
    data: {
      labels: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
      datasets: [{
        label: '销售额',
        data: [12000, 19000, 15000, 25000, 22000, 30000, 28000],
        borderColor: '#409EFF',
        backgroundColor: 'rgba(64, 158, 255, 0.1)',
        fill: true,
        tension: 0.4
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: 'top' },
        title: { display: true, text: '本周销售趋势' }
      },
      scales: {
        y: { beginAtZero: true }
      }
    }
  });
</script>
<style>
  .chart-container { padding: 16px; background: #f5f7fa; border-radius: 8px; }
  #salesChart { max-height: 300px; }
</style>
      `.trim()
    },
    table: {
      title: '用户数据表',
      description: '展示用户基本信息',
      widgetCode: `
<div class="table-container">
  <table class="user-table">
    <thead>
      <tr>
        <th>ID</th>
        <th>姓名</th>
        <th>邮箱</th>
        <th>状态</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>1</td>
        <td>张三</td>
        <td>zhangsan@example.com</td>
        <td><span class="status active">活跃</span></td>
      </tr>
      <tr>
        <td>2</td>
        <td>李四</td>
        <td>lisi@example.com</td>
        <td><span class="status inactive">离线</span></td>
      </tr>
      <tr>
        <td>3</td>
        <td>王五</td>
        <td>wangwu@example.com</td>
        <td><span class="status active">活跃</span></td>
      </tr>
    </tbody>
  </table>
</div>
<style>
  .table-container { padding: 16px; overflow-x: auto; }
  .user-table { width: 100%; border-collapse: collapse; }
  .user-table th, .user-table td {
    padding: 12px;
    text-align: left;
    border-bottom: 1px solid #eee;
  }
  .user-table th { background: #f5f7fa; font-weight: 600; }
  .status { padding: 4px 8px; border-radius: 4px; font-size: 12px; }
  .status.active { background: #67c23a; color: white; }
  .status.inactive { background: #909399; color: white; }
</style>
      `.trim()
    },
    calculator: {
      title: 'ROI 计算器',
      description: '计算投资回报率',
      widgetCode: `
<div class="calculator">
  <h3>ROI 计算器</h3>
  <div class="form-group">
    <label>初始投资金额 (¥)</label>
    <input type="number" id="initial" value="10000" />
  </div>
  <div class="form-group">
    <label>最终价值 (¥)</label>
    <input type="number" id="final" value="15000" />
  </div>
  <button onclick="calculateROI()">计算 ROI</button>
  <div id="result" class="result"></div>
</div>
<script>
function calculateROI() {
  const initial = parseFloat(document.getElementById('initial').value) || 0;
  const final = parseFloat(document.getElementById('final').value) || 0;
  const roi = ((final - initial) / initial * 100).toFixed(2);
  const profit = (final - initial).toFixed(2);

  document.getElementById('result').innerHTML = \`
    <div class="result-card">
      <div class="roi-value \${roi >= 0 ? 'positive' : 'negative'}">
        \${roi}%
      </div>
      <div class="profit-label">投资回报率</div>
      <div class="profit-value">
        \${profit >= 0 ? '+' : ''}\${profit} 元
      </div>
    </div>
  \`;
}
</script>
<style>
  .calculator { padding: 20px; max-width: 400px; }
  .calculator h3 { margin: 0 0 20px; color: #303133; }
  .form-group { margin-bottom: 16px; }
  .form-group label { display: block; margin-bottom: 8px; color: #606266; }
  .form-group input {
    width: 100%;
    padding: 10px;
    border: 1px solid #dcdfe6;
    border-radius: 4px;
    box-sizing: border-box;
  }
  button {
    width: 100%;
    padding: 12px;
    background: #409EFF;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 14px;
  }
  button:hover { background: #66b1ff; }
  .result { margin-top: 20px; }
  .result-card {
    text-align: center;
    padding: 20px;
    background: #f5f7fa;
    border-radius: 8px;
  }
  .roi-value { font-size: 36px; font-weight: bold; }
  .roi-value.positive { color: #67c23a; }
  .roi-value.negative { color: #f56c6c; }
  .profit-label { color: #909399; margin: 8px 0; }
  .profit-value { font-size: 18px; color: #303133; }
</style>
      `.trim()
    },
    progress: {
      title: '项目进度看板',
      description: '展示多个项目的完成进度',
      widgetCode: `
<div class="progress-board">
  <h3>项目进度看板</h3>
  <div class="project-list">
    <div class="project-item">
      <div class="project-header">
        <span class="project-name">电商平台重构</span>
        <span class="project-percent">75%</span>
      </div>
      <div class="progress-bar">
        <div class="progress-fill" style="width: 75%"></div>
      </div>
    </div>
    <div class="project-item">
      <div class="project-header">
        <span class="project-name">移动端适配</span>
        <span class="project-percent">45%</span>
      </div>
      <div class="progress-bar">
        <div class="progress-fill warning" style="width: 45%"></div>
      </div>
    </div>
    <div class="project-item">
      <div class="project-header">
        <span class="project-name">数据分析模块</span>
        <span class="project-percent">90%</span>
      </div>
      <div class="progress-bar">
        <div class="progress-fill success" style="width: 90%"></div>
      </div>
    </div>
    <div class="project-item">
      <div class="project-header">
        <span class="project-name">支付接口对接</span>
        <span class="project-percent">30%</span>
      </div>
      <div class="progress-bar">
        <div class="progress-fill danger" style="width: 30%"></div>
      </div>
    </div>
  </div>
</div>
<style>
  .progress-board { padding: 20px; }
  .progress-board h3 { margin: 0 0 20px; color: #303133; }
  .project-list { display: flex; flex-direction: column; gap: 16px; }
  .project-item { padding: 16px; background: #f5f7fa; border-radius: 8px; }
  .project-header { display: flex; justify-content: space-between; margin-bottom: 8px; }
  .project-name { font-weight: 500; color: #303133; }
  .project-percent { color: #909399; font-size: 14px; }
  .progress-bar { height: 8px; background: #e4e7ed; border-radius: 4px; overflow: hidden; }
  .progress-fill { height: 100%; background: #409EFF; transition: width 0.3s; }
  .progress-fill.warning { background: #E6A23C; }
  .progress-fill.success { background: #67C23A; }
  .progress-fill.danger { background: #F56C6C; }
</style>
      `.trim()
    }
  }

  streamWidget(type: string): Observable<{ content: string; isComplete: boolean }> {
    return new Observable<{ content: string; isComplete: boolean }>((subscriber) => {
      const template = this.widgetTemplates[type] || this.widgetTemplates.chart

      // 模拟 AI 流式输出 show-widget 代码块
      const chunks = this.generateStreamingChunks(template)

      let index = 0
      const interval = setInterval(() => {
        if (index < chunks.length) {
          subscriber.next({
            content: chunks[index],
            isComplete: index === chunks.length - 1
          })
          index++
        } else {
          clearInterval(interval)
          subscriber.complete()
        }
      }, 100) // 每100ms发送一块，让渐进效果更明显

      return () => clearInterval(interval)
    })
  }

  private generateStreamingChunks(template: WidgetTemplate): string[] {
    // 语义化分块：让 widget_code 内容也能逐步显示
    const chunks: string[] = []

    // 1. 发送 fence 开始标记
    chunks.push('```show-widget\n')

    // 2. 发送 JSON 开始部分（title 和 widget_code 键）
    const titleEscaped = JSON.stringify(template.title)
    chunks.push(`{"title":${titleEscaped},"widget_code":"`)

    // 3. 逐小块发送 widget_code 内容（模拟 AI 逐步生成 HTML）
    const htmlCode = template.widgetCode
    const htmlChunkSize = 20 // 每次 20 个字符
    for (let i = 0; i < htmlCode.length; i += htmlChunkSize) {
      // 转义 HTML 中的特殊字符
      let chunk = htmlCode.slice(i, i + htmlChunkSize)
      chunk = chunk
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\n/g, '\\n')
        .replace(/\r/g, '\\r')
        .replace(/\t/g, '\\t')
      chunks.push(chunk)
    }

    // 4. 发送 JSON 结束和 fence 结束标记
    chunks.push('"}\n```')

    return chunks
  }

  // 返回 SSE 格式化的数据块数组，用于 chat 端点
  createChatStreamData(): string[] {
    const chunks: string[] = []

    // 模拟 AI 对话文本
    chunks.push(
      JSON.stringify({ content: '好的，我来为您生成', isComplete: false }),
      JSON.stringify({ content: '一个交互式图表组件', isComplete: false }),
      JSON.stringify({ content: '，展示销售数据趋势。\n\n', isComplete: false })
    )

    // 添加 widget 代码块（语义化分块）
    const template = this.widgetTemplates.chart

    // Fence 开始
    chunks.push(JSON.stringify({ content: '```show-widget\n', isComplete: false }))

    // JSON 开始部分
    const titleEscaped = JSON.stringify(template.title)
    chunks.push(JSON.stringify({ content: `{"title":${titleEscaped},"widget_code":"`, isComplete: false }))

    // 逐步发送 widget_code
    const htmlCode = template.widgetCode
    const htmlChunkSize = 15
    for (let i = 0; i < htmlCode.length; i += htmlChunkSize) {
      let chunk = htmlCode.slice(i, i + htmlChunkSize)
      chunk = chunk
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\n/g, '\\n')
        .replace(/\r/g, '\\r')
        .replace(/\t/g, '\\t')
      chunks.push(JSON.stringify({ content: chunk, isComplete: false }))
    }

    // JSON 和 fence 结束
    chunks.push(JSON.stringify({ content: '"}\n```', isComplete: false }))
    chunks.push(JSON.stringify({ content: '', isComplete: true }))

    return chunks
  }

  getAvailableWidgets(): Array<{ type: string; title: string; description: string }> {
    return Object.entries(this.widgetTemplates).map(([type, template]) => ({
      type,
      title: template.title,
      description: template.description
    }))
  }
}
