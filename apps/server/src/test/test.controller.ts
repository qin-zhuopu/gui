import { Body, Controller, Post, Sse } from '@nestjs/common'
import { Observable, map } from 'rxjs'

interface TestSseBody {
  chunks: string[]
  interval?: number
}

@Controller('test')
export class TestController {
  @Post('sse')
  @Sse()
  streamTest(@Body() body: TestSseBody): Observable<MessageEvent> {
    const chunks = body.chunks || []
    const interval = body.interval ?? 100

    return new Observable<string>((subscriber) => {
      let index = 0
      const timer = setInterval(() => {
        if (index < chunks.length) {
          subscriber.next(chunks[index])
          index++
        } else {
          clearInterval(timer)
          subscriber.next('[DONE]')
          subscriber.complete()
        }
      }, interval)

      return () => clearInterval(timer)
    }).pipe(map((data) => ({ data } as MessageEvent)))
  }
}
