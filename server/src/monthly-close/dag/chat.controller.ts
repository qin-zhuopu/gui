/**
 * DAG 月结聊天 Controller（SSE token 流）
 *
 * 架构：
 *   前端发请求 → Controller 调用业务方法获取纯 Markdown → streamMarkdown 切分为 token SSE 输出
 *   前端 SSE 长连接 → eventBus 推送通知 → 前端渲染
 *
 * 端点：
 *   GET /api/mc/chat/send?message=xxx     用户发消息（SSE token 流响应）
 *   GET /api/mc/chat/action?actionId=xxx  用户点击按钮（SSE token 流响应）
 */

import { Controller, Get, Query, Res } from '@nestjs/common'
import { Response } from 'express'
import { streamMarkdown } from '../../sse'
import { dagService } from './dag-service'
import { eventBus } from './event-bus'
import {
  renderInit,
  renderStart,
  renderNotify,
  renderNodeDone,
  renderComplete,
  renderReset,
  renderWelcome,
  renderNotInitialized,
} from './chat-renderer'
import { COMPANIES } from './task-definition'
import type { NodeNotify, NodeState } from '../../workflow/types'

@Controller('mc/chat')
export class ChatController {

  /** 用户发送消息 — 返回 SSE token 流 */
  @Get('send')
  async send(@Query('message') message: string, @Res() res: Response) {
    const markdown = await this.handleMessage(message || '')
    await streamMarkdown(res, markdown)
  }

  /** 用户点击操作按钮 — 返回 SSE token 流 */
  @Get('action')
  async action(@Query('actionId') actionId: string, @Res() res: Response) {
    const markdown = await this.handleAction(actionId || '')
    await streamMarkdown(res, markdown)
  }

  // ─── 业务逻辑（返回纯 Markdown） ───

  private async handleMessage(message: string): Promise<string> {
    const msg = message.trim()

    // 意图：初始化
    if (/初始化|待办|任务列表/.test(msg)) {
      const summaries = dagService.init()
      return renderInit(summaries)
    }

    // 意图：重置
    if (/重置|重新开始/.test(msg)) {
      dagService.reset()
      return renderReset()
    }

    // 意图：启动公司月结
    const codeMatch = msg.match(/C\d{3}/i)
    if (codeMatch) {
      const code = codeMatch[0].toUpperCase()
      return await this.startCompanyFlow(code)
    }

    // 默认
    const todos = dagService.listTodos()
    if (todos.some(t => t.taskId)) {
      return '请输入公司编码（如 C001）开始处理月结。'
    }
    return renderNotInitialized()
  }

  private async handleAction(actionId: string): Promise<string> {
    // 初始化按钮
    if (actionId === 'init') {
      const summaries = dagService.init()
      return renderInit(summaries)
    }

    // 决策按钮：approve:C001:Z10 / skip:C001:Z11 / retry:C001:Z11
    const [decision, companyCode, nodeId] = actionId.split(':')
    if (!decision || !companyCode || !nodeId) {
      return '无效的操作。'
    }

    const result = await dagService.submit(
      companyCode,
      nodeId,
      decision as 'approve' | 'skip' | 'retry',
    )

    if (!result.ok) {
      return `⚠️ 操作失败：${result.error}`
    }

    // 决策提交成功，后续通知通过 SSE 长连接推送
    // 这里只返回确认文本
    const labels: Record<string, string> = { approve: '确认完成', skip: '已跳过', retry: '重试中' }
    return `✅ [${nodeId}] ${labels[decision] || decision}`
  }

  /** 启动公司月结并收集初始通知 */
  private async startCompanyFlow(companyCode: string): Promise<string> {
    const company = COMPANIES.find(c => c.code === companyCode)
    if (!company) return `未找到公司编码 ${companyCode}，请确认后重试。`

    // 收集 DAG 启动过程中产生的通知
    const collected: string[] = []
    collected.push(renderStart(companyCode))

    // 启动 DAG（通知会通过 eventBus 推送到 SSE 长连接）
    await dagService.start(companyCode)

    return collected.join('\n\n')
  }
}
