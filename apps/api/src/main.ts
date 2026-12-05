import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import * as Sentry from '@sentry/node'
import { AppModule } from './app.module'

async function bootstrap() {
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
      environment: process.env.NODE_ENV || 'development',
    })
  }

  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'warn', 'error'],
  })

  app.enableCors({ origin: true, credentials: true })

  const port = Number(process.env.PORT || 4000)
  await app.listen(port)
  console.log(
    JSON.stringify({
      level: 'info',
      service: '@private-voices/api',
      msg: `NestJS Fytro Orchestration API listening on port ${port}`,
      timestamp: new Date().toISOString(),
    })
  )
}

bootstrap()
