import https from 'node:https'
import type { FytroIntelligenceMode } from '@private-voices/shared'

const GROQ_KEY = process.env.GROQ_API_KEY || ''
const OPENAI_KEY = process.env.OPENAI_API_KEY || ''

export interface GatewayMessage {
  role: 'system' | 'user' | 'assistant'
  content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>
}

export interface GatewayOptions {
  mode?: FytroIntelligenceMode
  hasImages?: boolean
  temperature?: number
  maxTokens?: number
}

/**
 * Selects provider-agnostic model order based on task intelligence mode.
 * Lightweight models handle everyday Quick chats; stronger reasoning models
 * handle Deep Thinking, Research, Agent orchestration, and Background tasks.
 */
export function selectModelsForMode(
  mode: FytroIntelligenceMode = 'quick',
  hasImages = false
): string[] {
  if (hasImages) return ['qwen/qwen3.8-27b']
  if (mode === 'deep' || mode === 'research' || mode === 'agent' || mode === 'background') {
    return ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']
  }
  return ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']
}

function callGroqHttps(apiKey: string, payload: any): Promise<string> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload)
    const req = https.request(
      'https://api.groq.com/openai/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'Content-Length': Buffer.byteLength(data),
          'User-Agent': 'PrivateVoices-Fytro/3.0',
        },
        timeout: 35000,
      },
      (res) => {
        let body = ''
        res.on('data', (chunk) => {
          body += chunk
        })
        res.on('end', () => {
          try {
            const json = JSON.parse(body)
            if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300 && json.choices?.[0]?.message?.content) {
              resolve(String(json.choices[0].message.content))
            } else {
              reject(new Error(json.error?.message || `HTTP ${res.statusCode}`))
            }
          } catch (e) {
            reject(e)
          }
        })
      }
    )
    req.on('timeout', () => req.destroy(new Error('Groq request timed out')))
    req.on('error', reject)
    req.write(data)
    req.end()
  })
}

async function callOpenAI(messages: GatewayMessage[], opts: GatewayOptions): Promise<string | null> {
  if (!OPENAI_KEY) return null
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${OPENAI_KEY}`,
    },
    body: JSON.stringify({
      model: opts.mode === 'quick' ? 'gpt-4o-mini' : 'gpt-4o',
      messages,
      temperature: opts.temperature ?? 0.3,
      max_tokens: opts.maxTokens ?? 1800,
    }),
    signal: AbortSignal.timeout(35000),
  })
  if (!res.ok) return null
  const json = await res.json()
  return json?.choices?.[0]?.message?.content || null
}

/**
 * Non-streaming Model Gateway call used by the Multi-Agent Orchestrator,
 * Project Stage Runner, and Background Task Engine.
 */
export async function runGatewayCompletion(
  messages: GatewayMessage[],
  opts: GatewayOptions = {}
): Promise<string> {
  const models = selectModelsForMode(opts.mode || 'quick', opts.hasImages)

  if (GROQ_KEY) {
    for (const model of models) {
      try {
        const result = await callGroqHttps(GROQ_KEY, {
          model,
          messages,
          temperature: opts.temperature ?? 0.3,
          max_tokens: opts.maxTokens ?? (opts.hasImages ? 800 : 1800),
        })
        if (result.trim()) return result.trim()
      } catch (err) {
        console.warn(`[ModelGateway] Groq ${model} failed:`, err)
      }
    }
  }

  const openaiFallback = await callOpenAI(messages, opts).catch(() => null)
  if (openaiFallback && openaiFallback.trim()) {
    return openaiFallback.trim()
  }

  throw new Error('No AI provider was able to complete this request.')
}
