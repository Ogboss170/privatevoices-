import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedContext } from '@/lib/supabase/requestAuth'
import { cleanFytroResponseText } from '@private-voices/shared'

export async function POST(req: NextRequest) {
  try {
    const { user } = await getAuthenticatedContext(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const postContent = typeof body.postContent === 'string' ? body.postContent.slice(0, 1200) : ''
    const userComment = typeof body.userComment === 'string' ? body.userComment.slice(0, 800) : ''
    const recentComments: string[] = Array.isArray(body.recentComments)
      ? body.recentComments.slice(-6).map((c: any) => String(c).slice(0, 300))
      : []

    if (!userComment.trim()) {
      return NextResponse.json({ error: 'Comment text is required.' }, { status: 400 })
    }

    const apiKey = process.env.GROQ_API_KEY || process.env.EXPO_PUBLIC_GROQ_API_KEY
    if (!apiKey) {
      return NextResponse.json({
        reply:
          'Fytro Thread Co-Pilot is currently offline (API key not configured).',
      })
    }

    const systemPrompt =
      'You are Fytro, the neutral AI co-pilot inside Private Voices comment threads. ' +
      'Respond concisely (2-4 sentences) in clean plain text without markdown asterisks (*, **, ***) or # headings. ' +
      'Help fact-check claims, summarize the thread, or offer a balanced, constructive perspective. ' +
      'Never reveal or speculate on user identities.'

    const userPrompt = [
      postContent ? `Original post:\n"${postContent}"` : null,
      recentComments.length > 0 ? `Recent comments:\n- ${recentComments.join('\n- ')}` : null,
      `User tagged @fytro:\n"${userComment}"`,
    ]
      .filter(Boolean)
      .join('\n\n')

    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.4,
        max_tokens: 280,
      }),
    })

    if (!groqRes.ok) {
      return NextResponse.json(
        { reply: 'Fytro could not generate a thread reply right now. Please try again.' },
        { status: 200 }
      )
    }

    const data = await groqRes.json()
    const rawReply =
      data?.choices?.[0]?.message?.content?.trim() ||
      'I reviewed the thread, but could not generate a clear summary right now.'

    return NextResponse.json({ reply: cleanFytroResponseText(rawReply) })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to generate thread reply.' },
      { status: 500 }
    )
  }
}
