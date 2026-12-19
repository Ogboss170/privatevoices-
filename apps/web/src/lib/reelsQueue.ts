import { extractPostMediaAndCleanContent, type Post } from '@private-voices/shared'

/**
 * Loads the "next videos" queue shown after the tapped video in the full-screen
 * Reels viewer so users can swipe up/down between videos.
 *
 * Masked posts are read through `posts_public` (author_id hidden) so the client
 * never receives the real author of a masked video. Falls back to `posts` if the
 * view is not available yet.
 */
export async function fetchReelsQueue(
  supabase: any,
  excludePostId: string,
  currentUserId?: string | null,
  limit = 12
): Promise<Post[]> {
  const columns =
    'id, author_id, content, video_url, image_urls, is_masked, masked_persona, created_at, updated_at'

  let rows: any[] | null = null
  const viewRes = await supabase
    .from('posts_public')
    .select(columns)
    .not('video_url', 'is', null)
    .neq('id', excludePostId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (!viewRes.error && viewRes.data) {
    rows = viewRes.data
  } else {
    const baseRes = await supabase
      .from('posts')
      .select(columns)
      .not('video_url', 'is', null)
      .neq('id', excludePostId)
      .order('created_at', { ascending: false })
      .limit(limit)
    if (baseRes.error || !baseRes.data) return []
    // Never expose the author of a masked post to the client
    rows = baseRes.data.map((r: any) => (r.is_masked ? { ...r, author_id: null } : r))
  }
  if (!rows || rows.length === 0) return []

  const ids = rows.map((r) => r.id)
  const authorIds = Array.from(new Set(rows.map((r) => r.author_id).filter(Boolean))) as string[]

  const [profilesRes, likesRes, commentsRes] = await Promise.all([
    authorIds.length
      ? supabase.from('profiles').select('id, username, display_name, avatar_url, is_private').in('id', authorIds)
      : Promise.resolve({ data: [] }),
    supabase.from('likes').select('post_id, user_id').in('post_id', ids),
    supabase.from('comments').select('post_id').in('post_id', ids),
  ])

  const profileMap = new Map<string, any>((profilesRes.data ?? []).map((p: any) => [p.id, p]))
  const likeCounts = new Map<string, number>()
  const likedByMe = new Set<string>()
  for (const l of likesRes.data ?? []) {
    likeCounts.set(l.post_id, (likeCounts.get(l.post_id) ?? 0) + 1)
    if (currentUserId && l.user_id === currentUserId) likedByMe.add(l.post_id)
  }
  const commentCounts = new Map<string, number>()
  for (const c of commentsRes.data ?? []) {
    commentCounts.set(c.post_id, (commentCounts.get(c.post_id) ?? 0) + 1)
  }

  return rows.map((row): Post => {
    const author = row.author_id ? profileMap.get(row.author_id) : null
    const { content: cleanContent, imageUrls, videoUrl } = extractPostMediaAndCleanContent(
      row.content,
      row.image_urls,
      null,
      row.video_url
    )
    return {
      id: row.id,
      authorId: row.author_id ?? '',
      author: {
        id: author?.id ?? '',
        username: author?.username ?? 'user',
        displayName: author?.display_name || author?.username || 'User',
        avatarUrl: author?.avatar_url ?? null,
        bio: null,
        isPrivate: !!author?.is_private,
        followerCount: 0,
        followingCount: 0,
        postCount: 0,
      },
      content: cleanContent,
      imageUrls,
      videoUrl: videoUrl || row.video_url,
      hashtags: [],
      likeCount: likeCounts.get(row.id) ?? 0,
      commentCount: commentCounts.get(row.id) ?? 0,
      repostCount: 0,
      viewCount: 0,
      isLikedByMe: likedByMe.has(row.id),
      isSavedByMe: false,
      isRepostedByMe: false,
      isMasked: !!row.is_masked,
      maskedPersona: row.masked_persona || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at ?? row.created_at,
    } as Post
  })
}
