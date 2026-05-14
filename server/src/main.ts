import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { ValidationPipe } from '@nestjs/common'
import { ExpressAdapter } from '@nestjs/platform-express'
import { AppModule } from './app.module'

async function bootstrap() {
  const app = await NestFactory.create(
    AppModule,
    new ExpressAdapter(),
    { cors: true }
  )

  app.useGlobalPipes(new ValidationPipe({ transform: true }))
  app.setGlobalPrefix('api')

  await app.listen(3001)
  console.log('Widget Server running on http://localhost:3001/api')
}

bootstrap()
