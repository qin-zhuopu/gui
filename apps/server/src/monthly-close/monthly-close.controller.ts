import { Controller, Get, Post, Sse, Query, Body, Res } from '@nestjs/common'
import { Observable } from 'rxjs'
import { MessageEvent } from '@nestjs/common'
import { Response } from 'express'
import { MonthlyCloseService } from './monthly-close.service'

const svc = new MonthlyCloseService()

@Controller('monthly-close')
export class MonthlyCloseController {

  /** 获取待办公司列表 */
  @Get('todos')
  getTodos() {
    return svc.getTodos()
  }

  /** 启动某公司的月结流程 (旧版结构化事件) */
  @Get('start')
  @Sse()
  start(@Query('companyCode') companyCode: string): Observable<MessageEvent> {
    return svc.startWorkflow(companyCode)
  }

  /** 用户操作后继续 (旧版结构化事件) */
  @Post('action')
  @Sse()
  action(@Body() body: { actionId: string; companyCode: string }): Observable<MessageEvent> {
    return svc.handleAction(body.actionId, body.companyCode)
  }

  // ─── 纯 Markdown 聊天端点 ───

  /** 用户发送消息 (纯 Markdown SSE 流) */
  @Get('chat/start')
  chatStart(@Query('message') message: string, @Query('companyCode') companyCode: string, @Res() res: Response) {
    svc.chatStart(message, companyCode, res)
  }

  /** 用户操作按钮 (纯 Markdown SSE 流) */
  @Get('chat/action')
  chatAction(
    @Query('companyCode') companyCode: string,
    @Query('actionId') actionId: string,
    @Res() res: Response,
  ) {
    svc.chatAction(companyCode, actionId, res)
  }
}
