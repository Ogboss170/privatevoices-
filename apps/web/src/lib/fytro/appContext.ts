import type { SupabaseClient } from '@supabase/supabase-js'
import {
  DEFAULT_FYTRO_ECOSYSTEM_ACCESS,
  sanitizeFytroEcosystemAccess,
  type FytroEcosystemAccess,
  type FytroPageContext,
} from '@private-voices/shared'

/**
 * Fetches a bounded, backend-enforced, privacy-preserving snapshot of
 * Feed/Home, Explore, Today's Thought, Notifications, Own Profile, Create,
 * opt-in DMs, and Current Page Context.
 * Always checks authoritative DB permissions first so revocations apply immediately.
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

  // Always prefer authoritative DB settings so revoked permissions apply immediately
  let perms: FytroEcosystemAccess = options?.permissions
    ? sanitizeFytroEcosystemAccess(options.permissions)
    : { ...DEFAULT_FYTRO_ECOSYSTEM_ACCESS }

  try {
    const { data: priv } = await supabase
      .from('privacy_settings')
      .select('fytro_ecosystem_access')
      .eq('user_id', userId)
      .maybeSingle()
    if (priv?.fytro_ecosystem_access && typeof priv.fytro_ecosystem_access === 'object') {
      perms = sanitizeFytroEcosystemAccess(priv.fytro_ecosystem_access)
    }
  } catch {
    // Resilient if migration 087 hasn't been applied yet
  }

  const needPosts = perms.readFeed || perms.readExplore

  const [postsResult, thoughtResult, notifResult, profileResult, myPostsResult, convsResult] =
    await Promise.allSettled([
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
      perms.readProfile && !temporary
        ? supabase
            .from('profiles')
            .select('id, username, display_name, bio, is_private, created_at')
            .eq('id', userId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      perms.readProfile && !temporary
        ? supabase
            .from('posts')
            .select('id, content, is_masked, created_at')
            .eq('author_id', userId)
            .order('created_at', { ascending: false })
            .limit(6)
        : Promise.resolve({ data: [] as any[], error: null }),
      perms.readDMs && !temporary
        ? supabase
            .from('conversations')
            .select('id, is_group, title, last_message, last_message_at, user_a_id, user_b_id')
            .or('user_a_id.eq.' + userId + ',user_b_id.eq.' + userId)
            .order('last_message_at', { ascending: false })
            .limit(5)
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

  // 4. Own Profile & Posting Activity (only when granted and not in temporary/incognito mode)
  const myProfile =
    perms.readProfile && !temporary && profileResult.status === 'fulfilled' && !profileResult.value.error
      ? profileResult.value.data
      : null

  if (myProfile) {
    let followerCount = 0
    let followingCount = 0
    try {
      const [f1, f2] = await Promise.all([
        supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', userId),
        supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', userId),
      ])
      followerCount = f1.count || 0
      followingCount = f2.count || 0
    } catch {}

    const myPosts =
      myPostsResult.status === 'fulfilled' && !myPostsResult.value.error
        ? myPostsResult.value.data || []
        : []

    const myPostLines = myPosts.map((p: any) => {
      const tag = p.is_masked ? '[Masked]' : '[Public]'
      const snippet = String(p.content || '').replace(/\s+/g, ' ').trim().slice(0, 120)
      return '  - ' + tag + ' ' + (snippet || '[Media]')
    })

    sections.push(
      '[USER PROFILE & ANALYTICS]\n' +
        'Display Name: ' + (myProfile.display_name || 'Unset') + ' (@' + myProfile.username + ')\n' +
        'Bio: ' + (myProfile.bio || '(No bio set yet)') + '\n' +
        'Account Privacy: ' + (myProfile.is_private ? 'Private' : 'Public') + '\n' +
        'Followers: ' + followerCount + ' | Following: ' + followingCount + ' | Recent Posts Loaded: ' + myPosts.length +
        (myPostLines.length > 0 ? '\nRecent Posting Activity:\n' + myPostLines.join('\n') : '') +
        (perms.assistProfile
          ? '\nAssist Enabled: You may suggest bio improvements, profile organization, and audience insights, but NEVER edit the profile automatically.'
          : '\nAssist Disabled: Only summarize profile info without suggesting profile edits.')
    )
  }

  // 5. Create Composer Assistant
  if (perms.assistCreate) {
    sections.push(
      '[CREATE COMPOSER ASSISTANT]\n' +
        'You can help draft posts, rewrite thoughts, improve grammar, generate captions, suggest hashtags, structure long-form posts, write discussion questions, and prepare anonymous/masked posts. ' +
        'When the user is ready to post, provide the clean draft for them to review/publish in the Create composer. NEVER publish automatically.'
    )
  }

  // 6. Direct Messages (DM) Assistant — Opt-in & Strongest Privacy
  const convs =
    perms.readDMs && !temporary && convsResult.status === 'fulfilled' && !convsResult.value.error
      ? convsResult.value.data || []
      : []

  if (perms.readDMs && !temporary && convs.length > 0) {
    const partnerIds = Array.from(
      new Set(
        convs
          .filter((c: any) => !c.is_group)
          .map((c: any) => (c.user_a_id === userId ? c.user_b_id : c.user_a_id))
          .filter(Boolean)
      )
    )
    const partnerMap = new Map<string, string>()
    if (partnerIds.length > 0) {
      try {
        const { data: partners } = await supabase
          .from('profiles')
          .select('id, username, display_name')
          .in('id', partnerIds)
        for (const p of partners || []) {
          partnerMap.set(p.id, p.display_name || ('@' + p.username))
        }
      } catch {}
    }

    const dmLines = convs.map((c: any) => {
      const label = c.is_group
        ? 'Group: ' + (c.title || 'Group Chat')
        : 'DM with ' + (partnerMap.get(c.user_a_id === userId ? c.user_b_id : c.user_a_id) || 'Member')
      const preview = String(c.last_message || '').replace(/\s+/g, ' ').trim().slice(0, 120)
      return '• ' + label + ': ' + (preview || '(No messages)')
    })

    sections.push(
      '[DIRECT MESSAGES — OPT-IN ASSISTANT]\n' +
        dmLines.join('\n') +
        (perms.assistDMs
          ? '\nDM Assist Enabled: You may summarize, translate, explain tone, flag suspicious messages, and draft replies when asked. '
          : '\nDM Assist Disabled: Only summarize conversations if asked; do not draft DM replies. ') +
        'NEVER send messages automatically, and NEVER save private DM contents into Fytro Memory Vault or training data.'
    )
  }

  // 7. Current Page Context (when granted and not in temporary/incognito mode)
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
  if (!perms.readFeed) disabledScopes.push('Home / Feed')
  if (!perms.readExplore) disabledScopes.push('Explore')
  if (!perms.readNotifications || temporary) disabledScopes.push('Notifications')
  if (!perms.readTodaysThought) disabledScopes.push("Today's Thought")
  if (!perms.readProfile || temporary) disabledScopes.push('Profile Read')
  if (!perms.assistProfile || temporary) disabledScopes.push('Profile Assist')
  if (!perms.assistCreate) disabledScopes.push('Create Assist')
  if (!perms.readDMs || temporary) disabledScopes.push('DMs Read')
  if (!perms.assistDMs || temporary) disabledScopes.push('DMs Assist')
  if (!perms.readCurrentPage || temporary) disabledScopes.push('Current Page Context')

  const permissionGuardrails = [
    '',
    '',
    '[FYTRO 3-LEVEL PERMISSION ARCHITECTURE & OWASP AGENCY GUARDRAILS]',
    '• Level 1 — Read: Read authorized information and understand context only within scopes enabled in Fytro · Ecosystem Access.' +
      (disabledScopes.length > 0
        ? ' Disabled right now: ' +
          disabledScopes.join(', ') +
          '. If asked about a disabled area, politely explain it is turned off in Fytro · Ecosystem Access.'
        : ''),
    '• Level 2 — Assist: Analyze, summarize, recommend, discover, draft, and prepare actions (comments, posts, bio edits, DM replies) without executing them.',
    '• Level 3 — Act: Execute actions (like, bookmark, comment/reply, publish post, edit profile, send DM, delete/modify) ONLY after explicit user approval, and always subject to existing user permissions and backend authorization.',
    '• Proactive Suggestions (' +
      (perms.proactiveSuggestions ? 'Hybrid ON' : 'OFF') +
      '): ' +
      (perms.proactiveSuggestions
        ? 'You may offer brief, non-intrusive Level 2 suggestions based on granted Level 1 context, but wait for user trigger or approval before deeper access or Level 3 actions.'
        : 'Only reference ecosystem areas when the user explicitly asks.'),
    "• Hard Privacy & Authorization Boundary: Fytro never gains extra access simply because it is an AI feature. Private conversations (DMs) must NEVER automatically become Fytro memories or training material, and you must NEVER reveal or guess masked identities or access Whispers/other users' private data.",
  ].join('\n')

  return (
    permissionGuardrails +
    (sections.length > 0
      ? '\n\n[PRIVATE VOICES LIVE APP CONTEXT]\n' + sections.join('\n\n')
      : '')
  )
}
