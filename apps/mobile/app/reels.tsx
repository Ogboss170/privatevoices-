import React, { useEffect, useState } from 'react'
import { View, Text, ActivityIndicator, TouchableOpacity, StyleSheet } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft } from 'lucide-react-native'
import { extractPostMediaAndCleanContent, type Post } from '@private-voices/shared'
import { supabase } from '../lib/supabase'
import { fetchReelsQueue } from '../lib/reelsQueue'
import { MobileReelsModal } from '../components/MobileReelsModal'

export default function MobileReelsScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ v?: string }>()
  const targetId = typeof params.v === 'string' ? params.v : ''

  const [queue, setQueue] = useState<Post[]>([])
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    async function loadReels() {
      setLoading(true)
      try {
        const cols =
          'id, author_id, content, video_url, image_urls, is_masked, masked_persona, created_at, updated_at'

        // Run auth + first video lookup in parallel so video playback starts immediately
        const [userRes, firstRowRes] = await Promise.all([
          supabase.auth.getUser(),
          targetId
            ? supabase.from('posts_public').select(cols).eq('id', targetId).maybeSingle()
            : Promise.resolve({ data: null, error: null }),
        ])

        const uid = userRes.data?.user?.id ?? null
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
    if (router.canGoBack()) {
      router.back()
    } else {
      router.replace('/(tabs)')
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#a78bfa" />
        <Text style={styles.loadingText}>Loading Reels...</Text>
      </View>
    )
  }

  if (queue.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>Video not available</Text>
        <TouchableOpacity style={styles.backBtn} onPress={handleClose}>
          <ArrowLeft size={16} color="#fff" />
          <Text style={styles.backText}>Back to Feed</Text>
        </TouchableOpacity>
      </View>
    )
  }

  return (
    <MobileReelsModal
      visible={true}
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

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 13,
  },
  emptyTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  backText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
})
