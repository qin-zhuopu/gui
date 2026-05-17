import 'reflect-metadata'
import { config } from 'dotenv'
import { NestFactory } from '@nestjs/core'
import { ValidationPipe } from '@nestjs/common'
import { ExpressAdapter } from '@nestjs/platform-express'
import { AppModule } from './app.module'

// 加载项目根目录的 .env
config({ path: '../../.env' })

const API_PORT = Number(process.env.VITE_DEV_SERVER_PORT)

if (!API_PORT) {
  console.error('ERROR: VITE_DEV_SERVER_PORT not found in .env')
  process.exit(1)
}

async function bootstrap() {
  const app = await NestFactory.create(
    AppModule,
    new ExpressAdapter(),
    { cors: true }
  )

  app.useGlobalPipes(new ValidationPipe({ transform: true }))
  app.setGlobalPrefix('api')

  await app.listen(API_PORT)
  console.log(`Widget Server running on http://localhost:${API_PORT}/api`)
}

bootstrap()
