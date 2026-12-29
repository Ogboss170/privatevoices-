import type { SupabaseClient } from '@supabase/supabase-js'
import {
  DEFAULT_FYTRO_ECOSYSTEM_ACCESS,
  type FytroEcosystemAccess,
  type FytroPageContext,
} from '@private-voices/shared'

/**
 * Fetches a bounded, permission-gated, privacy-preserving snapshot of
 * Feed/Home, Explore, Today's Thought, Notifications, and Current Page Context.
 * Never exposes DMs, Whispers, restricted posts, or masked author identities.
 */
export async function buildFytroAppContext(
  supabase: SupabaseClient,
  userId: string,
  options?: {
    temporary?: boolean
    permissions?: Partial<FytroEcosystemAccess> | null
    pageContext?: FytroPageContext | null
  }
): Promise<string> {
  const temporary = Boolean(options?.temporary)

  let perms: FytroEcosystemAccess = {
    ...DEFAULT_FYTRO_ECOSYSTEM_ACCESS,
    ...(options?.permissions || {}),
  }

  // If caller did not pass explicit permissions, read user's saved settings
  if (!options?.permissions) {
    try {
      const { data: priv } = await supabase
        .from('privacy_settings')
        .select('fytro_ecosystem_access')
        .eq('user_id', userId)
        .maybeSingle()
      if (priv?.fytro_ecosystem_access && typeof priv.fytro_ecosystem_access === 'object') {
        perms = { ...perms, ...priv.fytro_ecosystem_access }
      }
    } catch {
      // Resilient if migration 087 hasn't been applied yet
    }
  }

  const needPosts = perms.readFeed || perms.readExplore

  const [postsResult, thoughtResult, notifResult] = await Promise.allSettled([
    needPosts
      ? supabase
          .from('posts_public')
          .select('id, author_id, content, is_masked, masked_persona, created_at')
          .order('created_at', { ascending: false })
          .limit(10)
      : Promise.resolve({ data: [] as any[], error: null }),
    perms.readTodaysThought
      ? supabase
          .from('daily_thought_prompts')
          .select('id, tag, prompt, active_date')
          .eq('is_active', true)
          .order('active_date', { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    perms.readNotifications && !temporary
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
    needPosts && postsResult.status === 'fulfilled' && !postsResult.value.error
      ? postsResult.value.data || []
      : []

  if (needPosts && posts.length === 0) {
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
    if (perms.readFeed) {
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
            authorMap.set(pr.id, pr.display_name || ('@' + pr.username))
          }
        } catch {}
      }

      const feedLines = posts.slice(0, 6).map((p) => {
        const who = p.is_masked
          ? 'Masked (' + (p.masked_persona || 'Masked Voice') + ')'
          : authorMap.get(p.author_id) || 'Member'
        const snippet = String(p.content || '').replace(/\s+/g, ' ').trim().slice(0, 140)
        return '• ' + who + ': ' + (snippet || '[Media post]')
      })
      sections.push('[HOME FEED — RECENT VOICES]\n' + feedLines.join('\n'))
    }

    if (perms.readExplore) {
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
        .map(([tag, count]) => tag + ' (' + count + ')')

      if (trendingTags.length > 0) {
        sections.push('[EXPLORE — TRENDING TOPICS]\n' + trendingTags.join(', '))
      }
    }
  }

  // 2. Today's Thought + Recent Reflections
  const thought =
    perms.readTodaysThought && thoughtResult.status === 'fulfilled' && !thoughtResult.value.error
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
        const who = c.is_masked ? 'Masked (' + (c.masked_persona || 'Masked Voice') + ')' : 'Member'
        return '  - ' + who + ': ' + String(c.content || '').replace(/\s+/g, ' ').trim().slice(0, 120)
      })
    } catch {}

    sections.push(
      "[TODAY'S THOUGHT]\nTag: " +
        thought.tag +
        '\nPrompt: "' +
        thought.prompt +
        '"' +
        (discussionLines.length > 0 ? '\nRecent Discussion:\n' + discussionLines.join('\n') : '')
    )
  }

  // 3. User Notifications (only when granted and not in temporary/incognito mode)
  const notifs =
    perms.readNotifications && !temporary && notifResult.status === 'fulfilled' && !notifResult.value.error
      ? notifResult.value.data || []
      : []

  if (notifs.length > 0) {
    const unreadCount = notifs.filter((n: any) => !n.is_read).length
    const notifLines = notifs.slice(0, 6).map((n: any) => {
      const status = n.is_read ? 'read' : 'unread'
      const text = [n.title, n.body].filter(Boolean).join(' — ').slice(0, 120)
      return '• [' + status + '] (' + n.type + ') ' + text
    })
    sections.push('[NOTIFICATIONS — ' + unreadCount + ' UNREAD]\n' + notifLines.join('\n'))
  }

  // 4. Current Page Context (when granted and not in temporary/incognito mode)
  const pc = options?.pageContext
  if (perms.readCurrentPage && !temporary && pc && (pc.title || pc.summary || pc.route)) {
    const parts = [
      pc.pageType ? 'Page Type: ' + pc.pageType : null,
      pc.route ? 'Route: ' + pc.route : null,
      pc.title ? 'Title: ' + pc.title : null,
      pc.summary ? 'Viewing Content: ' + String(pc.summary).slice(0, 500) : null,
    ].filter(Boolean)
    if (parts.length > 0) {
      sections.push('[CURRENT PAGE CONTEXT]\n' + parts.join('\n'))
    }
  }

  const disabledScopes: string[] = []
  if (!perms.readFeed) disabledScopes.push('Home Feed')
  if (!perms.readExplore) disabledScopes.push('Explore')
  if (!perms.readNotifications || temporary) disabledScopes.push('Notifications')
  if (!perms.readTodaysThought) disabledScopes.push("Today's Thought")
  if (!perms.readCurrentPage || temporary) disabledScopes.push('Current Page Context')

  const permissionGuardrails = [
    '',
    '',
    '[FYTRO PERMISSION TIERS & OWASP AGENCY GUARDRAILS]',
    '• Read: Only access areas the user has enabled in Fytro → Ecosystem Access.' +
      (disabledScopes.length > 0
        ? ' Disabled right now: ' +
          disabledScopes.join(', ') +
          '. If asked about a disabled area, politely explain it is turned off in Fytro → Ecosystem Access.'
        : ''),
    '• Automatic (within granted Read scopes): Analyze/summarize feed, Discover/search Explore, Navigate suggestions, and Recommend discussions.',
    '• Ask first: Interact (like or bookmark) and Communicate (comment or reply).',
    '• Explicit approval required: Publish (create a post) and Manage (delete or modify content).',
    '• Proactive Suggestions (' +
      (perms.proactiveSuggestions ? 'Hybrid ON' : 'OFF') +
      '): ' +
      (perms.proactiveSuggestions
        ? 'You may offer brief, non-intrusive suggestions based on granted context, but wait for user trigger or approval before deeper access or actions.'
        : 'Only reference ecosystem areas when the user explicitly asks.'),
    "• Hard Privacy Boundary: NEVER bypass user privacy permissions. You have NO access to private DMs, Whispers, restricted posts, or another person's private data, and you must NEVER reveal or guess masked identities.",
  ].join('\n')

  return (
    permissionGuardrails +
    (sections.length > 0
      ? '\n\n[PRIVATE VOICES LIVE APP CONTEXT]\n' + sections.join('\n\n')
      : '')
  )
}
