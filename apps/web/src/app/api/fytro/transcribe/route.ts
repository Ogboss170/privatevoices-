import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/supabase/requestAuth'

export const runtime = 'nodejs'

const GROQ_KEY = process.env.GROQ_API_KEY || ''
const MAX_AUDIO_BYTES = 10 * 1024 * 1024 // 10MB cap per clip

/**
 * POST /api/fytro/transcribe
 * Accepts multipart/form-data with a `file` audio clip (m4a / wav / webm / mp3)
 * and optional `language` (defaults to English). Returns `{ text }`.
 * Used by Fytro's voice button on mobile; the Groq key stays server-side.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!GROQ_KEY) {
      return NextResponse.json({ error: 'Voice transcription is not configured.' }, { status: 503 })
    }

    const form = await req.formData()
    const file = form.get('file')

    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: 'Missing audio file.' }, { status: 400 })
    }
    if (file.size === 0) {
      return NextResponse.json({ error: 'Audio clip is empty.' }, { status: 400 })
    }
    if (file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: 'Audio clip is too large.' }, { status: 413 })
    }

    const language = String(form.get('language') || 'en')
    const filename = (file as File).name || 'fytro-voice.m4a'

    const upstream = new FormData()
    upstream.append('file', file, filename)
    upstream.append('model', 'whisper-large-v3-turbo')
    upstream.append('response_format', 'json')
    upstream.append('language', language)

    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${GROQ_KEY}` },
      body: upstream,
      signal: AbortSignal.timeout(30000),
    })

    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      console.error('Groq transcription error:', res.status, detail.slice(0, 300))
      return NextResponse.json({ error: 'Transcription failed.' }, { status: 502 })
    }

    const json = await res.json()
    return NextResponse.json({ text: String(json?.text || '').trim() })
  } catch (err: any) {
    console.error('Fytro transcribe route error:', err)
    return NextResponse.json({ error: err?.message || 'Transcription error' }, { status: 500 })
  }
}
