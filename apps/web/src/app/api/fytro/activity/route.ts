import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedContext } from '@/lib/supabase/requestAuth'

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data, error } = await supabase
    .from('fytro_activity')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(40)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ activity: data || [] })
}

export async function PATCH(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  if (body?.markAllRead) {
    await supabase.from('fytro_activity').update({ is_read: true }).eq('user_id', user.id)
    return NextResponse.json({ ok: true })
  }
  if (body?.id) {
    await supabase
      .from('fytro_activity')
      .update({ is_read: true })
      .eq('id', body.id)
      .eq('user_id', user.id)
  }
  return NextResponse.json({ ok: true })
}
