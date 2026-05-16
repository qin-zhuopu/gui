import { Module } from '@nestjs/common'
import { WidgetController } from './widget/widget.controller'
import { MonthlyCloseController } from './monthly-close/monthly-close.controller'
import { DagController } from './monthly-close/dag/dag.controller'
import { TestController } from './test/test.controller'

@Module({
  controllers: [WidgetController, MonthlyCloseController, DagController, TestController],
})
export class AppModule {}
