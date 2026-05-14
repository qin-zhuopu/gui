import { Injectable } from '@nestjs/common'
import { Observable } from 'rxjs'

// 校验节点定义
interface ValidationNode {
  id: string
  name: string
  status: 'pending' | 'processing' | 'success' | 'error'
  error?: string
}

// 公司待办
interface CompanyTodo {
  companyCode: string
  companyName: string
  currentNode: number
  nodes: ValidationNode[]
}

@Injectable()
export class MonthlyCloseService {
  // 模拟数据：10个校验节点
  private validationNodes: Omit<ValidationNode, 'status' | 'error'>[] = [
    { id: '1', name: '期初余额核对' },
    { id: '2', name: '凭证审核' },
    { id: '3', name: '银行对账' },
    { id: '4', name: '往来核对' },
    { id: '5', name: '存货盘点' },
    { id: '6', name: '成本结转' },
    { id: '7', name: '税务申报' },
    { id: '8', name: '报表生成' },
    { id: '9', name: '关联交易核对' },
    { id: '10', name: '月结审批' }
  ]

  // 模拟公司数据
  private mockCompanies: CompanyTodo[] = [
    {
      companyCode: 'C001',
      companyName: '上海科技有限公司',
      currentNode: 7, // 卡在第7个节点
      nodes: []
    },
    {
      companyCode: 'C002',
      companyName: '北京商贸有限公司',
      currentNode: 10, // 全部完成
      nodes: []
    },
    {
      companyCode: 'C003',
      companyName: '深圳制造企业',
      currentNode: 3, // 卡在第3个节点
      nodes: []
    }
  ]

  getTodosStream(): Observable<{ content: string; isComplete: boolean }> {
    return new Observable<{ content: string; isComplete: boolean }>((subscriber) => {
      const chunks = this.generateStreamChunks()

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
      }, 80) // 每80ms发送一块

      return () => clearInterval(interval)
    })
  }

  private generateStreamChunks(): string[] {
    const chunks: string[] = []

    // 1. 用户提示
    chunks.push('获取我的财务月结待办\n\n')

    // 2. 概述
    chunks.push('正在查询您的财务月结待办...\n\n')
    chunks.push('当前共有 **3** 家公司需要处理月结，其中 **2** 家存在异常节点。\n\n')

    // 3. 生成整体的待办列表 widget
    const allRowsHtml = this.mockCompanies.map(company => this.generateCompanyWidget(company)).join('\n')

    const widgetHtml = `
<div style="font-family: -apple-system, sans-serif;">
  <div style="background: #f5f7fa; padding: 12px 16px; border-radius: 8px 8px 0 0; border: 1px solid #e4e7ed; border-bottom: none;">
    <strong style="color: #303133;">月结待办列表</strong>
  </div>
  <div style="background: white; border: 1px solid #e4e7ed; border-radius: 0 0 8px 8px; overflow: hidden;">
    ${allRowsHtml}
  </div>
</div>
    `.trim()

    const widgetJson = JSON.stringify({
      title: '月结待办',
      widget_code: widgetHtml
    })
    chunks.push(`\`\`\`show-widget\n${widgetJson}\n\`\`\`\n\n`)

    return chunks
  }

  private generateCompanyWidget(company: CompanyTodo): string {
    // 构建节点状态
    const nodes = this.validationNodes.map((node, idx) => {
      let status: 'success' | 'processing' | 'error' | 'pending'
      let error = ''

      if (idx < company.currentNode - 1) {
        status = 'success'
      } else if (idx === company.currentNode - 1) {
        // 当前节点
        if (company.companyCode === 'C001' && company.currentNode === 7) {
          status = 'error'
          error = '税号校验失败，请核对税务信息'
        } else if (company.companyCode === 'C003' && company.currentNode === 3) {
          status = 'error'
          error = '银行对账单金额不符，差异 12,500 元'
        } else {
          status = 'processing'
        }
      } else {
        status = 'pending'
      }

      return { ...node, status, error }
    })

    company.nodes = nodes

    // 计算进度
    const progress = (company.currentNode / 10) * 100

    // 找出当前卡住的节点
    const errorNode = nodes.find(n => n.status === 'error')
    const processingNode = nodes.find(n => n.status === 'processing')

    let statusText = ''
    if (errorNode) {
      statusText = `<span style="color: #f56c6c;">卡在：${errorNode.name}（${errorNode.error}）</span>`
    } else if (processingNode) {
      statusText = `<span style="color: #409eff;">进行中：${processingNode.name}</span>`
    } else {
      statusText = `<span style="color: #67c23a;">已完成</span>`
    }

    // 生成一行 HTML
    return `
<div class="todo-row" style="display: flex; align-items: center; padding: 12px 16px; background: white; border-bottom: 1px solid #e4e7ed; font-family: -apple-system, sans-serif;">
  <div style="flex: 0 0 200px;">
    <div style="font-weight: 500; color: #303133;">${company.companyName}</div>
    <div style="font-size: 12px; color: #909399;">${company.companyCode}</div>
  </div>
  <div style="flex: 0 0 100px; text-align: center;">
    <div style="font-size: 14px; font-weight: 500; color: ${this.getProgressColor(progress)};">${progress.toFixed(0)}%</div>
    <div style="height: 4px; background: #e4e7ed; border-radius: 2px; margin-top: 4px; overflow: hidden;">
      <div style="height: 100%; background: ${this.getProgressColor(progress)}; width: ${progress}%;"></div>
    </div>
  </div>
  <div style="flex: 1; font-size: 13px; color: #606266;">
    ${statusText}
  </div>
  <div style="flex: 0 0 120px; text-align: right;">
    <button onclick="alert('跳转到 ${company.companyCode} 处理页面')" style="padding: 6px 12px; background: #409eff; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 13px;">去处理</button>
  </div>
</div>
    `.trim()
  }

  private getProgressColor(progress: number): string {
    if (progress >= 100) return '#67c23a'
    if (progress >= 60) return '#409eff'
    if (progress >= 30) return '#e6a23c'
    return '#f56c6c'
  }
}
