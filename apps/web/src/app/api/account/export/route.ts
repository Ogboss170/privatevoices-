import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedContext } from '@/lib/supabase/requestAuth'

export async function GET(req: NextRequest) {
  try {
    const { supabase, user } = await getAuthenticatedContext(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const [
      profileRes,
      privacyRes,
      postsRes,
      commentsRes,
      whispersRes,
      messagesRes,
      savedRes,
      blocksRes,
      mutesRes,
    ] = await Promise.allSettled([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('privacy_settings').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('posts').select('id, content, media_url, media_type, is_masked, created_at').eq('author_id', user.id).order('created_at', { ascending: false }).limit(500),
      supabase.from('comments').select('id, post_id, content, created_at').eq('author_id', user.id).order('created_at', { ascending: false }).limit(500),
      supabase.from('whispers').select('id, content, is_read, created_at').eq('recipient_id', user.id).order('created_at', { ascending: false }).limit(500),
      supabase.from('messages').select('id, conversation_id, content, is_e2ee, created_at').eq('sender_id', user.id).order('created_at', { ascending: false }).limit(500),
      supabase.from('saved_posts').select('id, post_id, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(500),
      supabase.from('user_blocks').select('blocked_id, created_at').eq('blocker_id', user.id),
      supabase.from('user_mutes').select('muted_id, created_at').eq('muter_id', user.id),
    ])

    const val = (r: PromiseSettledResult<{ data: any }>) =>
      r.status === 'fulfilled' ? r.value.data ?? null : null

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      account: {
        id: user.id,
        email: user.email,
        createdAt: user.created_at,
      },
      profile: val(profileRes),
      privacySettings: val(privacyRes),
      posts: val(postsRes) || [],
      comments: val(commentsRes) || [],
      whispersReceived: val(whispersRes) || [],
      messagesSent: val(messagesRes) || [],
      savedPosts: val(savedRes) || [],
      blockedUsers: val(blocksRes) || [],
      mutedUsers: val(mutesRes) || [],
    }

    return new NextResponse(JSON.stringify(exportPayload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="private-voices-data-export.json"',
      },
    })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to export data.' },
      { status: 500 }
    )
  }
}
