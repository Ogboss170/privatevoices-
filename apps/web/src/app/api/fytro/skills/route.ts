import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedContext } from '@/lib/supabase/requestAuth'
import { FYTRO_SKILLS_CATALOG } from '@private-voices/shared'

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data, error } = await supabase
    .from('fytro_user_skills')
    .select('skill_id, enabled, granted_permissions, installed_at')
    .eq('user_id', user.id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ catalog: FYTRO_SKILLS_CATALOG, installed: data || [] })
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const skillId = String(body?.skillId || '').trim()
  const enabled = typeof body?.enabled === 'boolean' ? body.enabled : true

  const def = FYTRO_SKILLS_CATALOG.find((s) => s.id === skillId)
  if (!def) return NextResponse.json({ error: 'Unknown skill.' }, { status: 400 })

  const { data, error } = await supabase
    .from('fytro_user_skills')
    .upsert(
      {
        user_id: user.id,
        skill_id: skillId,
        enabled,
        granted_permissions: enabled ? def.permissions : [],
      },
      { onConflict: 'user_id,skill_id' }
    )
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ skill: data })
}
