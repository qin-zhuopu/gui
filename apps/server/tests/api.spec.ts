import { test, expect } from '@playwright/test'

test.describe('后端 API 测试', () => {
  test('GET /api/widget/types 应该返回所有 widget 类型', async () => {
    const response = await fetch('http://localhost:3001/api/widget/types')
    expect(response.status).toBe(200)

    const data = await response.json()
    expect(data).toHaveLength(4)

    const types = data.map((w: any) => w.type)
    expect(types).toContain('chart')
    expect(types).toContain('table')
    expect(types).toContain('calculator')
    expect(types).toContain('progress')
  })

  test('SSE /api/widget/generate 应该返回正确的格式', async () => {
    const response = await fetch('http://localhost:3001/api/widget/generate?type=chart')
    const text = await response.text()

    expect(text).toContain('data:')
    expect(text).toContain('content')
    expect(text).toContain('isComplete')
  })

  test('SSE /api/widget/chat 应该返回对话流', async () => {
    const response = await fetch('http://localhost:3001/api/widget/chat')
    const text = await response.text()

    expect(text).toContain('data:')
    expect(text).toContain('[DONE]')
  })
})
