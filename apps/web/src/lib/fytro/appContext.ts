import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Fetches a bounded, privacy-preserving snapshot of Feed/Home, Explore,
 * Today's Thought, and (when not in temporary/incognito mode) Notifications
 * so Fytro can answer questions about what is happening in Private Voices.
 */
export async function buildFytroAppContext(
  supabase: SupabaseClient,
  userId: string,
  options?: { temporary?: boolean }
): Promise<string> {
  const temporary = Boolean(options?.temporary)

  const [postsResult, thoughtResult, notifResult] = await Promise.allSettled([
    supabase
      .from('posts_public')
      .select('id, author_id, content, is_masked, masked_persona, created_at')
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('daily_thought_prompts')
      .select('id, tag, prompt, active_date')
      .eq('is_active', true)
      .order('active_date', { ascending: false })
      .limit(1)
      .maybeSingle(),
    !temporary
      ? supabase
          .from('notifications')
          .select('id, type, title, body, is_read, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(8)
      : Promise.resolve({ data: [] as any[], error: null }),
  ])

  const sections: string[] = []

  // 1. Feed / Home & Explore (Trending Topics)
  let posts: any[] =
    postsResult.status === 'fulfilled' && !postsResult.value.error
      ? postsResult.value.data || []
      : []

  if (posts.length === 0) {
    try {
      const fb = await supabase
        .from('posts')
        .select('id, author_id, content, is_masked, masked_persona, created_at')
        .order('created_at', { ascending: false })
        .limit(10)
      posts = (fb.data || []).map((p: any) =>
        p.is_masked ? { ...p, author_id: null } : p
      )
    } catch {
      posts = []
    }
  }

  if (posts.length > 0) {
    const authorIds = Array.from(
      new Set(posts.filter((p) => !p.is_masked && p.author_id).map((p) => p.author_id))
    )
    const authorMap = new Map<string, string>()
    if (authorIds.length > 0) {
      try {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, username, display_name')
          .in('id', authorIds)
        for (const pr of profs || []) {
          authorMap.set(pr.id, pr.display_name || `@${pr.username}`)
        }
      } catch {}
    }

    const hashtagCounts = new Map<string, number>()
    for (const p of posts) {
      const tags = String(p.content || '').match(/#[a-zA-Z0-9_]+/g) || []
      for (const t of tags) {
        const key = t.toLowerCase()
        hashtagCounts.set(key, (hashtagCounts.get(key) || 0) + 1)
      }
    }
    const trendingTags = Array.from(hashtagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag, count]) => `${tag} (${count})`)

    const feedLines = posts.slice(0, 6).map((p) => {
      const who = p.is_masked
        ? `Masked (${p.masked_persona || 'Masked Voice'})`
        : authorMap.get(p.author_id) || 'Member'
      const snippet = String(p.content || '').replace(/\s+/g, ' ').trim().slice(0, 140)
      return `• ${who}: ${snippet || '[Media post]'}`
    })

    sections.push(`[HOME FEED — RECENT VOICES]\n${feedLines.join('\n')}`)
    if (trendingTags.length > 0) {
      sections.push(`[EXPLORE — TRENDING TOPICS]\n${trendingTags.join(', ')}`)
    }
  }

  // 2. Today's Thought + Recent Reflections
  const thought =
    thoughtResult.status === 'fulfilled' && !thoughtResult.value.error
      ? thoughtResult.value.data
      : null

  if (thought) {
    let discussionLines: string[] = []
    try {
      const { data: pComments } = await supabase
        .from('prompt_comments')
        .select('id, content, is_masked, masked_persona, created_at')
        .eq('prompt_id', thought.id)
        .order('created_at', { ascending: false })
        .limit(5)
      discussionLines = (pComments || []).map((c: any) => {
        const who = c.is_masked ? `Masked (${c.masked_persona || 'Masked Voice'})` : 'Member'
        return `  - ${who}: ${String(c.content || '').replace(/\s+/g, ' ').trim().slice(0, 120)}`
      })
    } catch {}

    sections.push(
      `[TODAY'S THOUGHT]\nTag: ${thought.tag}\nPrompt: "${thought.prompt}"` +
        (discussionLines.length > 0
          ? `\nRecent Discussion:\n${discussionLines.join('\n')}`
          : '')
    )
  }

  // 3. User Notifications (only when not in temporary/incognito mode)
  const notifs =
    !temporary && notifResult.status === 'fulfilled' && !notifResult.value.error
      ? notifResult.value.data || []
      : []

  if (notifs.length > 0) {
    const unreadCount = notifs.filter((n: any) => !n.is_read).length
    const notifLines = notifs.slice(0, 6).map((n: any) => {
      const status = n.is_read ? 'read' : 'unread'
      const text = [n.title, n.body].filter(Boolean).join(' — ').slice(0, 120)
      return `• [${status}] (${n.type}) ${text}`
    })
    sections.push(
      `[NOTIFICATIONS — ${unreadCount} UNREAD]\n${notifLines.join('\n')}`
    )
  }

  if (sections.length === 0) return ''

  return (
    '\n\n[PRIVATE VOICES LIVE APP CONTEXT]\n' +
    'You have read-only access to the user\'s current Private Voices Feed/Home, Explore topics, Today\'s Thought, and Notifications below. ' +
    'Use this context only when relevant to what the user asks, and NEVER reveal or guess real identities behind Masked posts or Whispers.\n\n' +
    sections.join('\n\n')
  )
}
