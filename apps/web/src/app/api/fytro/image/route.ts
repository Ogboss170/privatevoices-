import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/supabase/requestAuth'

export const runtime = 'nodejs'

const OPENAI_KEY = process.env.OPENAI_API_KEY || ''
const HF_TOKEN = process.env.HF_TOKEN || ''

function stripCommandPrefix(raw: string): string {
  return raw
    .replace(
      /^(please\s+)?(can you\s+)?(generate|create|make|draw|paint|render|design)\s+(me\s+)?(an?\s+)?(image|picture|photo|illustration|art|artwork|wallpaper|logo)\s+(of\s+|for\s+|about\s+)?/i,
      ''
    )
    .trim() || raw.trim()
}

async function generateWithOpenAI(prompt: string): Promise<string | null> {
  if (!OPENAI_KEY) return null
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${OPENAI_KEY}`,
    },
    body: JSON.stringify({
      model: 'gpt-image-1',
      prompt,
      size: '1024x1024',
    }),
    signal: AbortSignal.timeout(45000),
  })
  if (!res.ok) return null
  const json = await res.json()
  const b64 = json?.data?.[0]?.b64_json
  if (b64) return `data:image/png;base64,${b64}`
  const url = json?.data?.[0]?.url
  return url || null
}

async function generateWithHuggingFace(prompt: string): Promise<string | null> {
  if (!HF_TOKEN) return null
  const res = await fetch(
    'https://api-inference.huggingface.co/models/black-forest-labs/FLUX.1-schnell',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${HF_TOKEN}`,
      },
      body: JSON.stringify({ inputs: prompt }),
      signal: AbortSignal.timeout(45000),
    }
  )
  if (!res.ok) return null
  const contentType = res.headers.get('content-type') || 'image/jpeg'
  const buf = Buffer.from(await res.arrayBuffer())
  return `data:${contentType};base64,${buf.toString('base64')}`
}

async function generateWithPollinations(prompt: string): Promise<string | null> {
  const seed = Math.floor(Math.random() * 1_000_000)
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
    prompt
  )}?width=1024&height=1024&nologo=true&seed=${seed}`
  const res = await fetch(url, {
    headers: { 'User-Agent': 'PrivateVoices-Fytro/2.0' },
    signal: AbortSignal.timeout(45000),
  })
  if (!res.ok) return null
  const contentType = res.headers.get('content-type') || 'image/jpeg'
  if (!contentType.startsWith('image/')) return null
  const buf = Buffer.from(await res.arrayBuffer())
  return `data:${contentType};base64,${buf.toString('base64')}`
}

/**
 * POST /api/fytro/image
 * Generates an image from a prompt for Fytro using configured providers
 * (OpenAI -> HuggingFace -> Pollinations fallback).
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const rawPrompt = String(body?.prompt || '').trim()
    if (!rawPrompt) {
      return NextResponse.json({ error: 'Prompt is required.' }, { status: 400 })
    }

    const prompt = stripCommandPrefix(rawPrompt).slice(0, 1000)

    const imageUrl =
      (await generateWithOpenAI(prompt).catch(() => null)) ||
      (await generateWithHuggingFace(prompt).catch(() => null)) ||
      (await generateWithPollinations(prompt).catch(() => null))

    if (!imageUrl) {
      return NextResponse.json(
        { error: 'Image generation is temporarily unavailable. Please try again.' },
        { status: 502 }
      )
    }

    return NextResponse.json({ imageUrl, prompt })
  } catch (err: any) {
    console.error('Fytro image route error:', err)
    return NextResponse.json(
      { error: err?.message || 'Image generation failed' },
      { status: 500 }
    )
  }
}
