import { Injectable, OnModuleInit } from '@nestjs/common'
import { createClient } from '@supabase/supabase-js'
import {
  FYTRO_SYSTEM_PROMPT,
  FYTRO_MODE_INSTRUCTIONS,
  FYTRO_INTELLIGENCE_INSTRUCTIONS,
  classifyFytroRequest,
  type FytroMode,
  type FytroIntelligenceMode,
} from '@private-voices/shared'
import { ModelGatewayService } from './model-gateway.service'
import { ResearchService } from './research.service'
import { QueueService, type FytroJobPayload } from './queue.service'

@Injectable()
export class FytroService implements OnModuleInit {
  constructor(
    private readonly gateway: ModelGatewayService,
    private readonly research: ResearchService,
    private readonly queue: QueueService
  ) {}

  onModuleInit() {
    this.queue.registerWorker(async (payload) => {
      await this.executeQueuedTask(payload)
    })
  }

  async verifyBearerUser(authHeader?: string) {
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!token || !url || !anonKey) return null

    const sb = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    })
    const { data, error } = await sb.auth.getUser(token)
    if (error || !data.user) return null
    return { user: data.user, supabase: sb }
  }

  async handleChat(body: {
    messages: Array<{ role: 'user' | 'assistant'; content: string }>
    mode?: FytroMode
    intelligenceMode?: FytroIntelligenceMode
  }) {
    const messages = body.messages || []
    const lastText = [...messages].reverse().find((m) => m.role === 'user')?.content || ''
    const classification = classifyFytroRequest(lastText, body.intelligenceMode)
    const modeGuidance = FYTRO_MODE_INSTRUCTIONS[body.mode || 'sanctuary'] || ''
    const intelGuidance = FYTRO_INTELLIGENCE_INSTRUCTIONS[classification.recommendedMode] || ''

    let researchBlock = ''
    if (classification.requestType === 'research' || classification.shouldSpawnAgents) {
      const res = await this.research.search(lastText)
      if (res.available) {
        researchBlock = `\n[Live Research]\n${res.answer || ''}\n${res.results.map((r) => `- ${r.title} (${r.url}): ${r.content}`).join('\n')}`
      }
    }

    const systemPrompt = `${FYTRO_SYSTEM_PROMPT}\n${modeGuidance}${intelGuidance}${researchBlock}`

    if (classification.shouldSpawnAgents && lastText.trim()) {
      const [researchOut, analysisOut, strategyOut] = await Promise.all([
        this.gateway.complete(
          [{ role: 'system', content: `${systemPrompt}\nRole: Research Agent.` }, { role: 'user', content: lastText }],
          { mode: 'research', maxTokens: 700 }
        ),
        this.gateway.complete(
          [{ role: 'system', content: `${systemPrompt}\nRole: Analysis Agent.` }, { role: 'user', content: lastText }],
          { mode: 'deep', maxTokens: 700 }
        ),
        this.gateway.complete(
          [{ role: 'system', content: `${systemPrompt}\nRole: Strategy Agent.` }, { role: 'user', content: lastText }],
          { mode: 'agent', maxTokens: 700 }
        ),
      ])

      const reply = await this.gateway.complete(
        [
          { role: 'system', content: `${FYTRO_SYSTEM_PROMPT}\nSynthesize these specialist agent findings into one coherent response.` },
          { role: 'user', content: `Goal: ${lastText}\n\n[Research]\n${researchOut}\n\n[Analysis]\n${analysisOut}\n\n[Strategy]\n${strategyOut}` },
        ],
        { mode: 'deep', maxTokens: 1500 }
      )
      return { reply, classification }
    }

    const reply = await this.gateway.complete(
      [
        { role: 'system', content: systemPrompt },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
      ],
      {
        mode: classification.recommendedMode,
        temperature: classification.requestType === 'creative' ? 0.7 : 0.25,
      }
    )

    return { reply, classification }
  }

  async enqueueJob(payload: FytroJobPayload) {
    return this.queue.enqueueBackgroundJob(payload)
  }

  private async executeQueuedTask(payload: FytroJobPayload) {
    const report = await this.gateway.complete(
      [
        { role: 'system', content: `${FYTRO_SYSTEM_PROMPT}\nExecute this background assignment thoroughly.` },
        { role: 'user', content: `${payload.title}\n\n${payload.prompt}` },
      ],
      { mode: 'background', maxTokens: 1500 }
    )
    console.log(
      JSON.stringify({
        level: 'info',
        service: 'FytroService',
        msg: 'Background job completed',
        taskId: payload.taskId,
        reportLength: report.length,
      })
    )
  }
}
