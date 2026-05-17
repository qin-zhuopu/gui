import { Controller, Get, Sse, MessageEvent, Query, Res } from '@nestjs/common'
import { Response } from 'express'
import { Observable } from 'rxjs'
import { map } from 'rxjs/operators'
import { WidgetService } from './widget.service'

const widgetService = new WidgetService()

@Controller('widget')
export class WidgetController {
  @Get('types')
  getTypes() {
    return widgetService.getAvailableWidgets()
  }

  @Get('generate')
  @Sse()
  generateWidget(@Query('type') type: string): Observable<MessageEvent> {
    return widgetService.streamWidget(type).pipe(
      map((data) => ({ data }))
    )
  }

  @Get('chat')
  chatStream(@Res() res: Response, @Query('prompt') _prompt?: string) {
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')

    const chunks = widgetService.createChatStreamData()

    let index = 0
    const sendNext = () => {
      if (index < chunks.length) {
        res.write(`data: ${chunks[index]}\n\n`)
        index++
        setTimeout(sendNext, 100)
      } else {
        res.write('data: [DONE]\n\n')
        res.end()
      }
    }

    setTimeout(sendNext, 100)
  }
}
