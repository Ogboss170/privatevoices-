import { NextRequest, NextResponse } from 'next/server'
import { runGatewayCompletion } from '@/lib/fytro/modelGateway'
import { LANGUAGE_OPTIONS } from '@private-voices/shared'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const text = String(body?.text || '').trim()
    const targetCode = String(body?.targetLanguage || 'en').trim()

    if (!text) {
      return NextResponse.json({ error: 'Text is required.' }, { status: 400 })
    }
    if (text.length > 4000) {
      return NextResponse.json({ error: 'Text exceeds 4000 character limit.' }, { status: 400 })
    }

    const langObj = LANGUAGE_OPTIONS.find((l) => l.code === targetCode)
    const targetName = langObj ? `${langObj.label} (${langObj.nativeName})` : targetCode

    const translatedText = await runGatewayCompletion(
      [
        {
          role: 'system',
          content:
            'You are a precise, natural translator. Translate the user text into the requested target language while preserving tone, formatting, mentions (@user), and hashtags (#tag). Output ONLY the translated text without quotes, preamble, or explanation.',
        },
        {
          role: 'user',
          content: `Target language: ${targetName}\n\nText:\n${text}`,
        },
      ],
      { mode: 'quick', temperature: 0.2, maxTokens: 1200 }
    )

    return NextResponse.json({
      translatedText: translatedText.trim(),
      targetLanguage: targetCode,
    })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Translation failed.' },
      { status: 500 }
    )
  }
}
