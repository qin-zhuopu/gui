import { Injectable } from '@nestjs/common'
import { Observable, Subject } from 'rxjs'
import { MessageEvent } from '@nestjs/common'
import { Response } from 'express'
import { COMPANIES, TASKS } from './events/task-definitions'
import { runPhase1, handlePhase1Action, SessionState, WorkflowEvent } from './events/phase1-runner'
import { runPhase2, handlePhase2Action } from './events/phase2-runner'
import {
  ChatSession,
  StreamWriter,
  generatePhase1ActionStream,
  generatePhase2ActionStream,
} from './events/chat-stream'
import { getChatConfig } from './config'

@Injectable()
export class MonthlyCloseService {
  // 内存会话存储
  private sessions = new Map<string, SessionState>()

  /** 获取当前用户的待办公司列表 */
  getTodos() {
    // mock: 假设当前用户是 于军华
    const user = '于军华'
    const myCompanies = COMPANIES.filter(c => c.user === user)
    return {
      user,
      companies: myCompanies.map(c => ({
        companyCode: c.code,
        companyName: c.name,
        progress: 0,
        status: 'not_started' as const,
        statusText: '待开始',
      })),
    }
  }

  /** 启动月结流程 (SSE stream) */
  startWorkflow(companyCode: string): Observable<MessageEvent> {
    const company = COMPANIES.find(c => c.code === companyCode)
    if (!company) {
      return new Observable(sub => {
        sub.next({ data: JSON.stringify({ type: 'error', message: '公司不存在' }) })
        sub.complete()
      })
    }

    const sessionId = `${companyCode}-${Date.now()}`
    const session: SessionState = {
      companyCode: company.code,
      companyName: company.name,
      taskStates: {},
      vouchers: [],
      skippedItems: [],
      currentPhase: 1,
    }
    this.sessions.set(sessionId, session)

    return new Observable<MessageEvent>(sub => {
      const eventSub = new Subject<WorkflowEvent>()
      eventSub.subscribe({
        next: event => {
          sub.next({ data: JSON.stringify(event) })
          this.sessions.set(sessionId, { ...session, ...event })
        },
        error: err => sub.error(err),
        complete: () => sub.complete(),
      })

      // 欢迎消息
      eventSub.next({
        type: 'chat:message',
        role: 'ai',
        content: `${company.name} 月结流程开始。当前期间 <b>2026年4月</b>。`,
        html: true,
      })

      // 启动阶段①
      runPhase1(eventSub as any, session).then(updated => {
        this.sessions.set(sessionId, updated)
        if (!updated.nextAction) {
          // 阶段①没有需要用户操作的 → 继续②
          this.runPhase2Internal(eventSub as any, updated, sessionId)
        } else {
          // 等待用户操作
          eventSub.next({ type: 'done' })
          sub.complete()
        }
      })
    })
  }

  /** 处理用户操作 (SSE stream) */
  handleAction(actionId: string, companyCode: string): Observable<MessageEvent> {
    // 找到最近的 session
    const sessionEntry = [...this.sessions.entries()]
      .reverse()
      .find(([, s]) => s.companyCode === companyCode)

    if (!sessionEntry) {
      return new Observable(sub => {
        sub.next({ data: JSON.stringify({ type: 'error', message: '会话不存在' }) })
        sub.complete()
      })
    }

    const [sessionId, session] = sessionEntry

    return new Observable<MessageEvent>(sub => {
      const eventSub = new Subject<WorkflowEvent>()
      eventSub.subscribe({
        next: event => sub.next({ data: JSON.stringify(event) }),
        error: err => sub.error(err),
        complete: () => sub.complete(),
      })

      this.processAction(eventSub as any, session, actionId, sessionId).then(updated => {
        this.sessions.set(sessionId, updated)
        eventSub.next({ type: 'done' })
        sub.complete()
      })
    })
  }

  private async processAction(
    sub: any,
    session: SessionState,
    actionId: string,
    sessionId: string,
  ): Promise<SessionState> {
    const na = session.nextAction

    // 阶段① 的操作
    if (['Z10', 'Z11', 'Z12', 'Z13', 'Z16'].includes(na || '')) {
      const updated = await handlePhase1Action(sub, session, actionId)
      this.sessions.set(sessionId, updated)

      if (!updated.nextAction) {
        // 阶段① 完成 → 进入阶段②
        await this.runPhase2Internal(sub, updated, sessionId)
      }
      return updated
    }

    // 阶段② 的操作
    if (['Z17', 'Z18', 'Z20', 'Z21', 'Z23'].includes(na || '')) {
      return handlePhase2Action(sub, session, actionId)
    }

    return session
  }

  private async runPhase2Internal(
    sub: any,
    session: SessionState,
    sessionId: string,
  ) {
    session.currentPhase = 2
    const updated = await runPhase2(sub, session)
    this.sessions.set(sessionId, updated)
  }

  // ─── 纯 Markdown 聊天模式 ───

  private chatSessions = new Map<string, ChatSession>()

  /** 设置 SSE 响应头 */
  private setupSSE(res: Response) {
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')
    res.flushHeaders()
  }


  /** 创建 SSE 流式输出器（统一切分 Markdown 字符串为 token 逐个输出） */
  private createStreamWriter(res: Response) {
    const cfg = getChatConfig()

    /**
     * 将完整 Markdown 字符串按 token 逐个流式输出
     * 普通文本按词切分，show-widget 内容按大块切分
     */
    const streamMarkdown = async (markdown: string) => {
      // 先按 show-widget 围栏拆分为段落
      const parts = markdown.split(/(```show-widget\n[\s\S]*?\n```)/)

      for (const part of parts) {
        if (part.startsWith('```show-widget')) {
          // widget 块：围栏标记 + JSON 按大块输出
          const lines = part.split('\n')
          // 第一行: ```show-widget
          res.write(`data: ${JSON.stringify(lines[0] + '\n')}\n\n`)
          await new Promise(r => setTimeout(r, cfg.widgetDelay))

          // 中间: JSON 内容，按 ~100 字符切分
          const jsonContent = lines.slice(1, -1).join('\n')
          const chunkSize = 100
          for (let i = 0; i < jsonContent.length; i += chunkSize) {
            res.write(`data: ${JSON.stringify(jsonContent.slice(i, i + chunkSize))}\n\n`)
            await new Promise(r => setTimeout(r, cfg.widgetDelay))
          }

          // 最后一行: ```
          res.write(`data: ${JSON.stringify('\n' + lines[lines.length - 1] + '\n')}\n\n`)
          await new Promise(r => setTimeout(r, cfg.widgetDelay))
        } else if (part) {
          // 普通文本：按词/字切分
          const tokens = part.match(/[\u4e00-\u9fff]|[a-zA-Z0-9_]+|\*{1,2}|[^\S\n]+|\n|./g) || []
          for (const token of tokens) {
            res.write(`data: ${JSON.stringify(token)}\n\n`)
            await new Promise(r => setTimeout(r, cfg.charDelay))
          }
        }
      }
    }

    const finish = () => {
      res.write('data: [DONE]\n\n')
      res.end()
    }

    return { streamMarkdown, finish }
  }

  /** 纯文本 SSE: 用户发送消息 */
  async chatStart(message: string, companyCode: string | undefined, res: Response) {
    this.setupSSE(res)
    const { streamMarkdown, finish } = this.createStreamWriter(res)

    try {
      // Mock 层：生成完整 Markdown 字符串
      const markdown = this.generateReply(message, companyCode)

      // SSE 层：统一切分输出
      await streamMarkdown(markdown)
    } catch (e) {
      res.write(`data: ${JSON.stringify(`\n⚠️ 出错了：${(e as Error).message}\n`)}\n\n`)
    }

    finish()
  }

  /** 纯文本 SSE: 用户操作按钮 */
  async chatAction(companyCode: string, actionId: string, res: Response) {
    this.setupSSE(res)
    const { streamMarkdown, finish } = this.createStreamWriter(res)

    try {
      // Mock 层：生成完整 Markdown 字符串
      const markdown = await this.generateActionReply(companyCode, actionId)

      // SSE 层：统一切分输出
      await streamMarkdown(markdown)
    } catch (e) {
      res.write(`data: ${JSON.stringify(`\n⚠️ 出错了：${(e as Error).message}\n`)}\n\n`)
    }

    finish()
  }

  // ─── Mock 层：生成完整 Markdown 字符串 ───

  /** 根据用户消息生成回复 Markdown */
  private generateReply(message: string, companyCode?: string): string {
    const intent = this.parseIntent(message)

    if (intent === 'list-todos') {
      return this.buildTodoListMarkdown()
    }

    if (intent === 'start-workflow') {
      const code = companyCode || this.extractCompanyCode(message)
      if (code) {
        return this.buildStartWorkflowMarkdown(code)
      }
      return `好的，我来帮您开始月结。请先选择要执行月结的公司：\n\n` + this.buildTodoListMarkdown()
    }

    // 默认欢迎
    return this.buildWelcomeMarkdown()
  }

  /** 根据 actionId 生成回复 Markdown */
  private async generateActionReply(companyCode: string, actionId: string): Promise<string> {
    // 选择公司开始月结
    if (actionId.startsWith('select-company-')) {
      const code = actionId.replace('select-company-', '')
      return this.buildStartWorkflowMarkdown(code)
    }

    // 正常流程操作：用 chat-stream 生成
    const session = this.chatSessions.get(companyCode)
    if (!session) {
      return '会话已过期，请重新开始月结流程。\n'
    }

    // 收集 write 输出到字符串
    let markdown = ''
    const write: StreamWriter = (token: string) => { markdown += token }

    let updated: ChatSession
    if (session.currentPhase === 1) {
      updated = await generatePhase1ActionStream(write, session, actionId)
    } else if (session.currentPhase === 2) {
      updated = await generatePhase2ActionStream(write, session, actionId)
    } else {
      return '流程已完成 🎉\n'
    }
    this.chatSessions.set(companyCode, updated)
    return markdown
  }

  // ─── Markdown 模板生成 ───

  private buildWelcomeMarkdown(): string {
    const widgetHtml = `<div style="display:flex;gap:8px;padding:8px;flex-wrap:wrap"><button style="padding:8px 16px;background:#fff;border:1px solid #e0e0e0;border-radius:18px;cursor:pointer;font-size:12px;color:#555" onmouseover="this.style.borderColor='#e8600a';this.style.color='#e8600a'" onmouseout="this.style.borderColor='#e0e0e0';this.style.color='#555'" onclick="parent.postMessage({type:'action',actionId:'select-company-146'},'*')">📋 查看待办</button><button style="padding:8px 16px;background:#e8600a;color:#fff;border:none;border-radius:18px;cursor:pointer;font-size:12px" onclick="parent.postMessage({type:'action',actionId:'select-company-146'},'*')">🚀 开始月结</button></div>`
    const widgetJson = JSON.stringify({ title: '', widget_code: widgetHtml })

    return `您好！我是总账月结助手。\n\n我可以帮您：\n- 📋 查看月结待办\n- 🚀 执行月结流程（记账审核、总账检查等）\n\n请告诉我您需要什么帮助，或者直接选择：\n\n\`\`\`show-widget\n${widgetJson}\n\`\`\`\n`
  }

  private buildTodoListMarkdown(): string {
    const user = '于军华'
    const myCompanies = COMPANIES.filter(c => c.user === user)

    const buttonsHtml = myCompanies.map(c => {
      return `<div style="display:flex;align-items:center;padding:10px 12px;border:1px solid #e8e8e8;border-radius:8px;margin-bottom:6px;cursor:pointer;transition:all 0.15s" onmouseover="this.style.borderColor='#e8600a';this.style.boxShadow='0 2px 8px rgba(232,96,10,0.1)'" onmouseout="this.style.borderColor='#e8e8e8';this.style.boxShadow='none'" onclick="parent.postMessage({type:'action',actionId:'select-company-${c.code}'},'*')"><div style="flex:1"><div style="font-weight:500;font-size:13px;color:#333">${c.name}</div><div style="font-size:11px;color:#999;margin-top:2px">公司代码：${c.code}</div></div><div style="padding:4px 12px;background:#e8600a;color:#fff;border-radius:4px;font-size:11px">开始月结</div></div>`
    }).join('')
    const widgetCode = `<div style="padding:8px">${buttonsHtml}</div>`
    const widgetJson = JSON.stringify({ title: '月结待办', widget_code: widgetCode })

    return `当前用户：**${user}**，共 ${myCompanies.length} 家公司待月结：\n\n\`\`\`show-widget\n${widgetJson}\n\`\`\`\n`
  }

  private buildStartWorkflowMarkdown(companyCode: string): string {
    const company = COMPANIES.find(c => c.code === companyCode)
    if (!company) {
      return `未找到公司代码 ${companyCode}，请确认后重试。\n`
    }

    // 创建 session
    const session: ChatSession = {
      companyCode: company.code,
      companyName: company.name,
      currentPhase: 1,
      taskStates: {},
      vouchers: [],
      skippedItems: [],
    }

    const { companyName } = session
    const stageDivider = `\n---\n\n## ① 记账与审核\n\n---\n\n`
    const actionBtnHtml = `<div style="display:flex;gap:8px;padding:8px"><button style="padding:6px 14px;background:#e8600a;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px" onclick="parent.postMessage({type:'action',actionId:'z10ok'},'*')">已完成</button></div>`
    const actionJson = JSON.stringify({ title: '', widget_code: actionBtnHtml })

    session.taskStates['Z10'] = 'rn'
    session.nextAction = 'Z10'
    this.chatSessions.set(companyCode, session)

    return `${stageDivider}${companyName} 月结流程开始，当前期间 **2026年4月**。\n\n**[Z10]** 记账类业务处理，请先完成股份支付、费用预提等。\n\n\`\`\`show-widget\n${actionJson}\n\`\`\`\n`
  }

  // ─── 意图解析 ───

  private parseIntent(message: string): 'list-todos' | 'start-workflow' | 'unknown' {
    const msg = message.toLowerCase()
    if (msg.includes('待办') || msg.includes('列表') || msg.includes('查看')) {
      return 'list-todos'
    }
    if (msg.includes('开始') || msg.includes('月结') || msg.includes('执行') || msg.includes('启动')) {
      return 'start-workflow'
    }
    return 'unknown'
  }

  private extractCompanyCode(message: string): string | undefined {
    const match = message.match(/(\d{3})/)
    const company = COMPANIES.find(c => c.code === match?.[1])
    return company?.code
  }
}
