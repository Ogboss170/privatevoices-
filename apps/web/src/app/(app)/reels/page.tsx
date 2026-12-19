'use client'

import React, { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loader2, ArrowLeft } from 'lucide-react'
import { extractPostMediaAndCleanContent, type Post } from '@private-voices/shared'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import ReelsViewerModal from '@/components/feed/ReelsViewerModal'
import { fetchReelsQueue } from '@/lib/reelsQueue'

function ReelsPageContent(): React.JSX.Element {
  const router = useRouter()
  const searchParams = useSearchParams()
  const targetId = searchParams.get('v') || searchParams.get('post') || ''

  const [queue, setQueue] = useState<Post[]>([])
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const supabase = createSupabaseBrowserClient()

    async function loadReels() {
      setLoading(true)
      try {
        const cols =
          'id, author_id, content, video_url, image_urls, is_masked, masked_persona, created_at, updated_at'

        // Run auth + first video lookup in parallel so video playback starts immediately
        const [authRes, firstRowRes] = await Promise.all([
          supabase.auth.getUser(),
          targetId
            ? supabase.from('posts_public').select(cols).eq('id', targetId).maybeSingle()
            : Promise.resolve({ data: null, error: null }),
        ])

        const uid = authRes.data?.user?.id ?? null
        if (active) setCurrentUserId(uid)

        let row: any = firstRowRes.data
        if (targetId && (!row || firstRowRes.error)) {
          const baseRes = await supabase
            .from('posts')
            .select(cols)
            .eq('id', targetId)
            .maybeSingle()
          if (baseRes.data) {
            row = baseRes.data.is_masked ? { ...baseRes.data, author_id: null } : baseRes.data
          }
        }

        if (row?.video_url && active) {
          const { content: cleanContent, imageUrls, videoUrl } = extractPostMediaAndCleanContent(
            row.content,
            row.image_urls,
            null,
            row.video_url
          )
          const immediatePost: Post = {
            id: row.id,
            authorId: row.author_id ?? '',
            author: {
              id: row.author_id ?? '',
              username: row.is_masked ? 'masked' : 'user',
              displayName: row.is_masked ? row.masked_persona || 'Masked Voice' : 'Creator',
              avatarUrl: null,
              bio: null,
              isPrivate: false,
              followerCount: 0,
              followingCount: 0,
              postCount: 0,
            },
            content: cleanContent,
            imageUrls,
            videoUrl: videoUrl || row.video_url,
            hashtags: [],
            likeCount: 0,
            commentCount: 0,
            repostCount: 0,
            viewCount: 0,
            isLikedByMe: false,
            isSavedByMe: false,
            isRepostedByMe: false,
            isMasked: !!row.is_masked,
            maskedPersona: row.masked_persona || null,
            createdAt: row.created_at,
            updatedAt: row.updated_at ?? row.created_at,
          } as Post

          // Render video immediately without waiting for counts or next-video queue
          setQueue([immediatePost])
          setLoading(false)

          // Hydrate author + counts + swipe queue in the background
          Promise.all([
            row.author_id && !row.is_masked
              ? supabase
                  .from('profiles')
                  .select('id, username, display_name, avatar_url, is_private')
                  .eq('id', row.author_id)
                  .maybeSingle()
              : Promise.resolve({ data: null }),
            supabase.from('likes').select('*', { count: 'exact', head: true }).eq('post_id', row.id),
            supabase.from('comments').select('*', { count: 'exact', head: true }).eq('post_id', row.id),
            uid
              ? supabase
                  .from('likes')
                  .select('post_id')
                  .match({ post_id: row.id, user_id: uid })
                  .maybeSingle()
              : Promise.resolve({ data: null }),
            fetchReelsQueue(supabase, row.id, uid, 8),
          ])
            .then(([profRes, likesRes, commentsRes, myLikeRes, extra]) => {
              if (!active) return
              const author = profRes.data as any
              const hydrated: Post = {
                ...immediatePost,
                author: author
                  ? {
                      ...immediatePost.author,
                      id: author.id,
                      username: author.username || 'user',
                      displayName: author.display_name || author.username || 'User',
                      avatarUrl: author.avatar_url ?? null,
                    }
                  : immediatePost.author,
                likeCount: likesRes.count ?? 0,
                commentCount: commentsRes.count ?? 0,
                isLikedByMe: !!myLikeRes.data,
              }
              setQueue([hydrated, ...extra])
            })
            .catch(() => {})
          return
        }

        // Direct /reels visit with no ?v= param
        const extra = await fetchReelsQueue(
          supabase,
          '00000000-0000-0000-0000-000000000000',
          uid,
          8
        )
        if (active) setQueue(extra)
      } catch {
        if (active) setQueue([])
      } finally {
        if (active) setLoading(false)
      }
    }

    loadReels()
    return () => {
      active = false
    }
  }, [targetId])

  const handleClose = () => {
    if (window.history.length > 1) {
      router.back()
    } else {
      router.push('/feed')
    }
  }

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black text-white flex flex-col items-center justify-center gap-3">
        <Loader2 size={28} className="animate-spin text-brand-400" />
        <p className="text-xs text-white/60">Loading Reels...</p>
      </div>
    )
  }

  if (queue.length === 0) {
    return (
      <div className="fixed inset-0 bg-black text-white flex flex-col items-center justify-center p-6 text-center gap-4">
        <p className="text-base font-bold">Video not available</p>
        <button
          type="button"
          onClick={handleClose}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-sm font-semibold transition-colors"
        >
          <ArrowLeft size={16} />
          <span>Back to Feed</span>
        </button>
      </div>
    )
  }

  return (
    <ReelsViewerModal
      posts={queue}
      initialPostId={queue[0].id}
      currentUserId={currentUserId}
      onClose={handleClose}
      onPostUpdate={(postId, patch) => {
        setQueue((prev) => prev.map((p) => (p.id === postId ? { ...p, ...patch } : p)))
      }}
    />
  )
}

export default function ReelsPage(): React.JSX.Element {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 bg-black text-white flex items-center justify-center">
          <Loader2 size={28} className="animate-spin text-brand-400" />
        </div>
      }
    >
      <ReelsPageContent />
    </Suspense>
  )
}
