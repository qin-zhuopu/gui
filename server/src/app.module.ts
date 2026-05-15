import { Module } from '@nestjs/common'
import { WidgetController } from './widget/widget.controller'
import { MonthlyCloseController } from './monthly-close/monthly-close.controller'
import { TestController } from './test/test.controller'

@Module({
  controllers: [WidgetController, MonthlyCloseController, TestController],
})
export class AppModule {}
