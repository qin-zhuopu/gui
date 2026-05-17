/**
 * DAG 驱动的月结 Controller
 *
 * 端点：
 * - GET  /api/mc/events          SSE 长连接（通知推送 + 心跳）
 * - POST /api/mc/init            初始化所有公司任务
 * - POST /api/mc/start           启动某公司月结
 * - POST /api/mc/submit          提交决策
 * - GET  /api/mc/todos           获取待办列表
 * - GET  /api/mc/task            获取某公司任务详情
 * - POST /api/mc/reset           重置所有任务
 */

import { Controller, Get, Post, Query, Body, Res, Req } from '@nestjs/common'
import { Response, Request } from 'express'
import { dagService } from './dag-service'
import { eventBus } from './event-bus'
import { NODE_SCHEMAS } from './node-schemas'
import { getMockNodeData } from './node-schemas'
import { buildWidgetHtml } from './widget-builder'

let clientIdCounter = 0

@Controller('mc')
export class DagController {

  /** SSE 长连接 — 前端通过此端点接收所有异步通知 */
  @Get('events')
  events(@Req() req: Request, @Res() res: Response) {
    const clientId = `client-${++clientIdCounter}-${Date.now()}`
    const lastEventId = req.headers['last-event-id'] as string | undefined

    eventBus.addClient(clientId, res, lastEventId)

    // 连接建立后立即发送当前状态
    const todos = dagService.listTodos()
    res.write(`event: connected\ndata: ${JSON.stringify({ clientId, todos })}\n\n`)
  }

  /** 获取节点 Schema（数据结构 + 表单定义） */
  @Get('schema')
  schema(@Query('nodeId') nodeId?: string) {
    if (nodeId) {
      const s = NODE_SCHEMAS[nodeId]
      if (!s) return { ok: false, error: `节点 ${nodeId} 无 schema 定义` }
      return { ok: true, data: s }
    }
    return { ok: true, data: NODE_SCHEMAS }
  }

  /** 获取节点的 mock 数据（结构化） */
  @Get('mock-data')
  mockData(@Query('nodeId') nodeId: string, @Query('retryCount') retryCount?: string) {
    const data = getMockNodeData(nodeId, retryCount ? parseInt(retryCount, 10) : 0)
    return { ok: true, data }
  }

  /** 获取节点的 widget HTML（根据 mock 数据渲染） */
  @Get('widget-preview')
  widgetPreview(@Query('nodeId') nodeId: string, @Query('retryCount') retryCount?: string) {
    const data = getMockNodeData(nodeId, retryCount ? parseInt(retryCount, 10) : 0)
    const html = buildWidgetHtml(nodeId, data)
    return { ok: true, data: { nodeId, html, rawData: data } }
  }

  /** 初始化所有公司的月结任务 */
  @Post('init')
  init() {
    const summaries = dagService.init()
    return { ok: true, data: summaries }
  }

  /** 启动某公司的月结流程 */
  @Post('start')
  async start(@Body() body: { companyCode: string }) {
    const result = await dagService.start(body.companyCode)
    return result
  }

  /** 提交决策（approve / skip / retry） */
  @Post('submit')
  async submit(@Body() body: { companyCode: string; nodeId: string; decision: 'approve' | 'skip' | 'retry'; remark?: string }) {
    const result = await dagService.submit(
      body.companyCode,
      body.nodeId,
      body.decision,
      body.remark || '',
    )
    return result
  }

  /** 获取待办列表 */
  @Get('todos')
  todos() {
    return { ok: true, data: dagService.listTodos() }
  }

  /** 获取某公司的任务详情 */
  @Get('task')
  task(@Query('companyCode') companyCode: string) {
    const task = dagService.getTask(companyCode)
    if (!task) {
      return { ok: false, error: `公司 ${companyCode} 未初始化` }
    }
    return { ok: true, data: task }
  }

  /** 重置所有任务 */
  @Post('reset')
  reset() {
    const summaries = dagService.reset()
    return { ok: true, data: summaries }
  }
}
