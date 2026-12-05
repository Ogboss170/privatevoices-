import { Controller, Get, Post, Body, Headers, UnauthorizedException } from '@nestjs/common'
import { FytroService } from './fytro.service'
import { ResearchService } from './research.service'

@Controller()
export class FytroController {
  constructor(
    private readonly fytro: FytroService,
    private readonly research: ResearchService
  ) {}

  @Get('health')
  health() {
    return { ok: true, service: '@private-voices/api', timestamp: new Date().toISOString() }
  }

  @Post('fytro/chat')
  async chat(@Headers('authorization') auth: string, @Body() body: any) {
    const ctx = await this.fytro.verifyBearerUser(auth)
    if (!ctx) throw new UnauthorizedException('Unauthorized')
    return this.fytro.handleChat(body)
  }

  @Post('fytro/research')
  async runResearch(@Headers('authorization') auth: string, @Body() body: { query: string }) {
    const ctx = await this.fytro.verifyBearerUser(auth)
    if (!ctx) throw new UnauthorizedException('Unauthorized')
    return this.research.search(String(body?.query || ''))
  }

  @Post('fytro/jobs')
  async enqueueJob(@Headers('authorization') auth: string, @Body() body: any) {
    const ctx = await this.fytro.verifyBearerUser(auth)
    if (!ctx) throw new UnauthorizedException('Unauthorized')
    return this.fytro.enqueueJob({
      taskId: String(body?.taskId || ''),
      userId: ctx.user.id,
      title: String(body?.title || 'Background Task'),
      prompt: String(body?.prompt || ''),
      projectId: body?.projectId || null,
    })
  }
}
