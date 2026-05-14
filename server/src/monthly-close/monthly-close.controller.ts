import { Controller, Get, Sse, MessageEvent } from '@nestjs/common'
import { Observable } from 'rxjs'
import { map } from 'rxjs/operators'
import { MonthlyCloseService } from './monthly-close.service'

const monthlyCloseService = new MonthlyCloseService()

@Controller('monthly-close')
export class MonthlyCloseController {
  @Get('todos')
  @Sse()
  getTodos(): Observable<MessageEvent> {
    return monthlyCloseService.getTodosStream().pipe(
      map((data) => ({ data }))
    )
  }
}
