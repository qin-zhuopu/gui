/**
 * 节点数据结构 + Widget 渲染 单元测试
 *
 * 验证：
 * 1. 每个节点都有 schema 定义（数据字段 + 决策表单）
 * 2. mock 数据符合 schema 定义的字段
 * 3. widget-builder 能根据 mock 数据生成包含关键内容的 HTML
 * 4. 生成的 HTML 能嵌入 show-widget 围栏（chat-renderer 集成）
 */

import { NODE_SCHEMAS, getMockNodeData } from '../src/monthly-close/dag/node-schemas'
import type { Z10Data, Z11Data, Z12Data, Z13Data, Z16Data } from '../src/monthly-close/dag/node-schemas'
import { buildWidgetHtml } from '../src/monthly-close/dag/widget-builder'
import { renderNotify } from '../src/monthly-close/dag/chat-renderer'

interface TestNotify {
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

describe('节点 Schema 定义', () => {
  const requiredNodes = ['Z10', 'Z11', 'Z12', 'Z13', 'Z16']

  it('所有需要人工决策的节点都有 schema', () => {
    for (const nodeId of requiredNodes) {
      expect(NODE_SCHEMAS[nodeId]).toBeDefined()
      expect(NODE_SCHEMAS[nodeId].nodeId).toBe(nodeId)
    }
  })

  it('每个 schema 都有 dataFields 和 decisionForm', () => {
    for (const nodeId of requiredNodes) {
      const schema = NODE_SCHEMAS[nodeId]
      expect(schema.dataFields.length).toBeGreaterThan(0)
      expect(schema.decisionForm).toBeDefined()
      expect(schema.decisionForm.options.length).toBeGreaterThan(0)
      expect(schema.decisionForm.hasRemark).toBe(true)
    }
  })

  it('manual-confirm 节点有 approve + skip 选项', () => {
    const manualNodes = ['Z10', 'Z12', 'Z13', 'Z16']
    for (const nodeId of manualNodes) {
      const form = NODE_SCHEMAS[nodeId].decisionForm
      const values = form.options.map(o => o.value)
      expect(values).toContain('approve')
      expect(values).toContain('skip')
      expect(values).not.toContain('retry')
    }
  })

  it('check-retry 节点有 approve + skip + retry 选项', () => {
    const form = NODE_SCHEMAS['Z11'].decisionForm
    const values = form.options.map(o => o.value)
    expect(values).toContain('approve')
    expect(values).toContain('skip')
    expect(values).toContain('retry')
  })

  it('dataFields 每个字段都有 key/label/type/description', () => {
    for (const nodeId of requiredNodes) {
      for (const field of NODE_SCHEMAS[nodeId].dataFields) {
        expect(field.key).toBeTruthy()
        expect(field.label).toBeTruthy()
        expect(['text', 'number', 'table', 'list', 'summary']).toContain(field.type)
        expect(field.description).toBeTruthy()
      }
    }
  })
})

describe('Mock 数据符合 Schema', () => {

  it('Z10 mock 数据包含 schema 定义的所有字段', () => {
    const data = getMockNodeData('Z10') as unknown as Z10Data
    expect(data.voucherCount).toBeGreaterThan(0)
    expect(data.totalAmount).toBeGreaterThan(0)
    expect(data.checkpoints.length).toBeGreaterThan(0)
  })

  it('Z11 mock 数据包含异常明细', () => {
    const data = getMockNodeData('Z11') as unknown as Z11Data
    expect(data.errorCount).toBe(3)
    expect(data.errors).toHaveLength(3)
    expect(data.errors[0]).toHaveProperty('voucherId')
    expect(data.errors[0]).toHaveProperty('problem')
    expect(data.errors[0]).toHaveProperty('amount')
    expect(data.suggestion).toBeTruthy()
    expect(data.retryCount).toBe(0)
  })

  it('Z11 retry 数据 retryCount 递增', () => {
    const data1 = getMockNodeData('Z11', 1) as unknown as Z11Data
    expect(data1.retryCount).toBe(1)
    expect(data1.errorCount).toBe(1)

    const data2 = getMockNodeData('Z11', 2) as unknown as Z11Data
    expect(data2.retryCount).toBe(2)
  })

  it('Z12 mock 数据包含计提明细', () => {
    const data = getMockNodeData('Z12') as unknown as Z12Data
    expect(data.items.length).toBeGreaterThan(0)
    expect(data.items[0]).toHaveProperty('subject')
    expect(data.items[0]).toHaveProperty('amount')
    expect(data.items[0]).toHaveProperty('status')
    expect(data.totalAmount).toBeGreaterThan(0)
  })

  it('Z13 mock 数据包含折旧和摊销', () => {
    const data = getMockNodeData('Z13') as unknown as Z13Data
    expect(data.depreciation).toBeGreaterThan(0)
    expect(data.amortization).toBeGreaterThan(0)
    expect(data.voucherIds.length).toBeGreaterThan(0)
  })

  it('Z16 mock 数据包含已完成项', () => {
    const data = getMockNodeData('Z16') as unknown as Z16Data
    expect(data.completedItems.length).toBeGreaterThan(0)
    expect(data.completedItems[0]).toHaveProperty('name')
    expect(data.completedItems[0]).toHaveProperty('amount')
    expect(data.pendingCheck).toBeTruthy()
  })
})

describe('Widget Builder — 数据 → HTML', () => {

  it('Z10 widget 包含凭证数和金额', () => {
    const data = getMockNodeData('Z10')
    const html = buildWidgetHtml('Z10', data)
    expect(html).toContain('156')
    expect(html).toContain('12,450,000')
    expect(html).toContain('凭证日期')
  })

  it('Z11 widget 包含异常凭证表格', () => {
    const data = getMockNodeData('Z11')
    const html = buildWidgetHtml('Z11', data)
    expect(html).toContain('#1042')
    expect(html).toContain('#1078')
    expect(html).toContain('#1103')
    expect(html).toContain('借贷不平')
    expect(html).toContain('12,500')
  })

  it('Z11 retry widget 显示重试次数', () => {
    const data = getMockNodeData('Z11', 1)
    const html = buildWidgetHtml('Z11', data)
    expect(html).toContain('第 1 次重试')
    expect(html).toContain('#1042')
    expect(html).not.toContain('#1078') // retry 后只剩 1 条
  })

  it('Z12 widget 包含计提明细表格', () => {
    const data = getMockNodeData('Z12')
    const html = buildWidgetHtml('Z12', data)
    expect(html).toContain('工资及社保')
    expect(html).toContain('580,000')
    expect(html).toContain('733,500')
  })

  it('Z13 widget 包含折旧和摊销金额', () => {
    const data = getMockNodeData('Z13')
    const html = buildWidgetHtml('Z13', data)
    expect(html).toContain('125,000')
    expect(html).toContain('38,000')
    expect(html).toContain('GL-C001-04-DEP-001')
  })

  it('Z16 widget 包含已完成项和待确认提示', () => {
    const data = getMockNodeData('Z16')
    const html = buildWidgetHtml('Z16', data)
    expect(html).toContain('损益结转')
    expect(html).toContain('2,150,000')
    expect(html).toContain('资产减值')
  })

  it('未定义节点返回空字符串', () => {
    const html = buildWidgetHtml('Z99', {})
    expect(html).toBe('')
  })
})

describe('Chat Renderer 集成 — 通过通用接口获取完整卡片', () => {

  function makeNotify(nodeId: string, taskType: string, data: Record<string, unknown>): TestNotify {
    const labels: Record<string, any> = {
      'manual-confirm': { approve: { label: '确认完成' }, skip: { label: '强制跳过' } },
      'check-retry': { approve: { label: '同意' }, skip: { label: '跳过' }, retry: { label: '已修复请重试' } },
    }
    return {
      taskId: 'test',
      nodeId,
      nodeName: NODE_SCHEMAS[nodeId]?.name || nodeId,
      state: 'pending_human',
      taskType,
      options: labels[taskType],
      data,
      companyCode: 'C001',
    }
  }

  it('renderNotify 输出包含 show-widget 围栏', () => {
    const data = getMockNodeData('Z10')
    data.widgetHtml = buildWidgetHtml('Z10', data)
    const md = renderNotify(makeNotify('Z10', 'manual-confirm', data))
    expect(md).toContain('```show-widget')
    expect(md).toContain('```')
  })

  it('renderNotify 输出包含节点标识和名称', () => {
    const data = getMockNodeData('Z10')
    data.widgetHtml = buildWidgetHtml('Z10', data)
    const md = renderNotify(makeNotify('Z10', 'manual-confirm', data))
    expect(md).toContain('Z10')
    expect(md).toContain('记账凭证录入')
  })

  it('renderNotify 输出包含备注输入框', () => {
    const data = getMockNodeData('Z10')
    data.widgetHtml = buildWidgetHtml('Z10', data)
    const md = renderNotify(makeNotify('Z10', 'manual-confirm', data))
    expect(md).toContain('remark-Z10')
    expect(md).toContain('placeholder')
  })

  it('renderNotify 输出包含操作按钮', () => {
    const data = getMockNodeData('Z10')
    data.widgetHtml = buildWidgetHtml('Z10', data)
    const md = renderNotify(makeNotify('Z10', 'manual-confirm', data))
    expect(md).toContain('确认完成')
    expect(md).toContain('强制跳过')
    expect(md).toContain("submitDecision('approve')")
    expect(md).toContain("submitDecision('skip')")
  })

  it('check-retry 节点包含 retry 按钮', () => {
    const data = getMockNodeData('Z11')
    data.widgetHtml = buildWidgetHtml('Z11', data)
    const md = renderNotify(makeNotify('Z11', 'check-retry', data))
    expect(md).toContain('已修复请重试')
    expect(md).toContain("submitDecision('retry')")
  })

  it('widget_code 中包含业务数据（Z11 异常表格）', () => {
    const data = getMockNodeData('Z11')
    data.widgetHtml = buildWidgetHtml('Z11', data)
    const md = renderNotify(makeNotify('Z11', 'check-retry', data))
    // widget_code 是 JSON 编码的，解析验证
    const match = md.match(/```show-widget\n([\s\S]*?)\n```/)
    expect(match).toBeTruthy()
    const json = JSON.parse(match![1])
    expect(json.widget_code).toContain('#1042')
    expect(json.widget_code).toContain('借贷不平')
  })

  it('所有需要人工的节点都能生成有效的 show-widget Markdown', () => {
    const nodes = [
      { nodeId: 'Z10', taskType: 'manual-confirm' },
      { nodeId: 'Z11', taskType: 'check-retry' },
      { nodeId: 'Z12', taskType: 'manual-confirm' },
      { nodeId: 'Z13', taskType: 'manual-confirm' },
      { nodeId: 'Z16', taskType: 'manual-confirm' },
    ]

    for (const { nodeId, taskType } of nodes) {
      const data = getMockNodeData(nodeId)
      data.widgetHtml = buildWidgetHtml(nodeId, data)
      const md = renderNotify(makeNotify(nodeId, taskType, data))

      // 基本结构验证
      expect(md).toContain('```show-widget')
      expect(md).toContain(`remark-${nodeId}`)
      expect(md).toContain('submitDecision')

      // JSON 可解析
      const match = md.match(/```show-widget\n([\s\S]*?)\n```/)
      expect(match).toBeTruthy()
      expect(() => JSON.parse(match![1])).not.toThrow()
    }
  })
})
