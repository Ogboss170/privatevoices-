import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getAuthenticatedContext } from '@/lib/supabase/requestAuth'

export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await getAuthenticatedContext(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    if (body?.confirm !== 'DELETE') {
      return NextResponse.json(
        { error: 'Confirmation required. Send { confirm: "DELETE" }.' },
        { status: 400 }
      )
    }

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL

    if (serviceKey && supabaseUrl) {
      const admin = createClient(supabaseUrl, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })

      const cleanupSteps = [
        admin.from('push_tokens').delete().eq('user_id', user.id),
        admin.from('user_e2ee_keys').delete().eq('user_id', user.id),
        admin.from('privacy_settings').delete().eq('user_id', user.id),
        admin.from('notifications').delete().eq('recipient_id', user.id),
        admin.from('user_blocks').delete().or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`),
        admin.from('user_mutes').delete().or(`muter_id.eq.${user.id},muted_id.eq.${user.id}`),
        admin.from('whispers').delete().eq('recipient_id', user.id),
        admin.from('comments').delete().eq('author_id', user.id),
        admin.from('posts').delete().eq('author_id', user.id),
        admin.from('messages').delete().eq('sender_id', user.id),
        admin.from('profiles').delete().eq('id', user.id),
      ]
      await Promise.allSettled(cleanupSteps)

      const { error: authErr } = await admin.auth.admin.deleteUser(user.id)
      if (authErr) {
        return NextResponse.json(
          { error: authErr.message || 'Failed to delete authentication record.' },
          { status: 500 }
        )
      }

      return NextResponse.json({ ok: true, authDeleted: true })
    }

    // Fallback when service role key is not configured: call SECURITY DEFINER RPC
    const { error: rpcErr } = await supabase.rpc('delete_my_account')
    if (!rpcErr) {
      return NextResponse.json({ ok: true, authDeleted: true })
    }

    const { error: profileErr } = await supabase.from('profiles').delete().eq('id', user.id)
    if (profileErr) {
      return NextResponse.json({ error: profileErr.message }, { status: 500 })
    }

    return NextResponse.json({ ok: true, authDeleted: false })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Account deletion failed.' },
      { status: 500 }
    )
  }
}
