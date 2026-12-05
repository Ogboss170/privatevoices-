import { Injectable } from '@nestjs/common'
import type { FytroIntelligenceMode } from '@private-voices/shared'

export interface GatewayMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

@Injectable()
export class ModelGatewayService {
  private readonly groqKey = process.env.GROQ_API_KEY || ''
  private readonly openaiKey = process.env.OPENAI_API_KEY || ''

  selectModels(mode: FytroIntelligenceMode = 'quick'): string[] {
    if (mode === 'deep' || mode === 'research' || mode === 'agent' || mode === 'background') {
      return ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']
    }
    return ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']
  }

  async complete(
    messages: GatewayMessage[],
    opts: { mode?: FytroIntelligenceMode; temperature?: number; maxTokens?: number } = {}
  ): Promise<string> {
    const models = this.selectModels(opts.mode || 'quick')

    if (this.groqKey) {
      for (const model of models) {
        try {
          const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${this.groqKey}`,
            },
            body: JSON.stringify({
              model,
              messages,
              temperature: opts.temperature ?? 0.3,
              max_tokens: opts.maxTokens ?? 1600,
            }),
            signal: AbortSignal.timeout(30000),
          })
          if (res.ok) {
            const json: any = await res.json()
            const content = json?.choices?.[0]?.message?.content
            if (content && String(content).trim()) return String(content).trim()
          }
        } catch (err) {
          console.warn(JSON.stringify({ level: 'warn', service: 'ModelGatewayService', model, err: String(err) }))
        }
      }
    }

    if (this.openaiKey) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.openaiKey}`,
        },
        body: JSON.stringify({
          model: opts.mode === 'quick' ? 'gpt-4o-mini' : 'gpt-4o',
          messages,
          temperature: opts.temperature ?? 0.3,
          max_tokens: opts.maxTokens ?? 1600,
        }),
        signal: AbortSignal.timeout(30000),
      })
      if (res.ok) {
        const json: any = await res.json()
        const content = json?.choices?.[0]?.message?.content
        if (content && String(content).trim()) return String(content).trim()
      }
    }

    throw new Error('No AI provider was able to complete this request.')
  }
}
