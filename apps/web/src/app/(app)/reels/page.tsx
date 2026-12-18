'use client'

import React, { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loader2, ArrowLeft } from 'lucide-react'
import type { Post } from '@private-voices/shared'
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
        const {
          data: { user },
        } = await supabase.auth.getUser()
        const uid = user?.id ?? null
        if (active) setCurrentUserId(uid)

        let firstPost: Post | null = null
        if (targetId) {
          const cols =
            'id, author_id, content, video_url, image_urls, is_masked, masked_persona, created_at, updated_at'
          let row: any = null
          const pubRes = await supabase
            .from('posts_public')
            .select(cols)
            .eq('id', targetId)
            .maybeSingle()

          if (!pubRes.error && pubRes.data) {
            row = pubRes.data
          } else {
            const baseRes = await supabase
              .from('posts')
              .select(cols)
              .eq('id', targetId)
              .maybeSingle()
            if (baseRes.data) {
              row = baseRes.data.is_masked ? { ...baseRes.data, author_id: null } : baseRes.data
            }
          }

          if (row?.video_url) {
            let author: any = null
            if (row.author_id && !row.is_masked) {
              const { data: prof } = await supabase
                .from('profiles')
                .select('id, username, display_name, avatar_url, is_private')
                .eq('id', row.author_id)
                .maybeSingle()
              author = prof
            }

            const [{ count: likeCount }, { count: commentCount }, myLikeRes] = await Promise.all([
              supabase.from('likes').select('*', { count: 'exact', head: true }).eq('post_id', row.id),
              supabase.from('comments').select('*', { count: 'exact', head: true }).eq('post_id', row.id),
              uid
                ? supabase
                    .from('likes')
                    .select('post_id')
                    .match({ post_id: row.id, user_id: uid })
                    .maybeSingle()
                : Promise.resolve({ data: null }),
            ])

            firstPost = {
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
              content: row.content || '',
              imageUrls: row.image_urls || [],
              videoUrl: row.video_url,
              hashtags: [],
              likeCount: likeCount ?? 0,
              commentCount: commentCount ?? 0,
              repostCount: 0,
              viewCount: 0,
              isLikedByMe: !!myLikeRes.data,
              isSavedByMe: false,
              isRepostedByMe: false,
              isMasked: !!row.is_masked,
              maskedPersona: row.masked_persona || null,
              createdAt: row.created_at,
              updatedAt: row.updated_at ?? row.created_at,
            } as Post
          }
        }

        const extra = await fetchReelsQueue(supabase, targetId || '00000000-0000-0000-0000-000000000000', uid)
        if (!active) return
        const combined = firstPost ? [firstPost, ...extra] : extra
        setQueue(combined)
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
