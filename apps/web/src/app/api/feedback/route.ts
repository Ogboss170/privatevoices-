import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getAuthenticatedContext } from '@/lib/supabase/requestAuth'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const category = typeof body.category === 'string' ? body.category.trim() : 'bug'
    const title = typeof body.title === 'string' ? body.title.trim() : ''
    const description = typeof body.description === 'string' ? body.description.trim() : ''
    const contactEmail = typeof body.contactEmail === 'string' ? body.contactEmail.trim() : ''

    if (!description || description.length < 10) {
      return NextResponse.json(
        { error: 'Please provide at least 10 characters describing your feedback or bug.' },
        { status: 400 }
      )
    }

    const { supabase, user } = await getAuthenticatedContext(req)
    const fullDescription = [
      title ? `Title: ${title}` : null,
      description,
      contactEmail ? `Contact: ${contactEmail}` : null,
    ]
      .filter(Boolean)
      .join('\n\n')

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL

    const writer =
      serviceKey && supabaseUrl
        ? createClient(supabaseUrl, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : supabase

    const { error } = await writer.from('bug_reports').insert({
      user_id: user?.id ?? null,
      category: category || 'bug',
      description: fullDescription,
      status: 'open',
      platform: 'web-public',
    })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Submission failed.' }, { status: 500 })
  }
}
