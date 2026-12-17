'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { Bell, Sparkles, SlidersHorizontal, Plus, Users, Menu, X, Radio } from 'lucide-react'
import PostCard from '@/components/feed/PostCard'
import StoriesTray from '@/components/stories/StoriesTray'
import PeopleYouMayKnow from '@/components/social/PeopleYouMayKnow'
import DailyThoughtStarter from '@/components/feed/DailyThoughtStarter'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import type { Post, FeedMode } from '@private-voices/shared'
import { extractPostMediaAndCleanContent } from '@private-voices/shared'
import { FeedAlgorithmEngine } from '@/lib/feed/feed.engine'

const TABS = [
  { id: 'for-you', label: 'For You' },
  { id: 'following', label: 'Following' },
  { id: 'trending', label: 'Trending' },
  { id: 'latest', label: 'Latest' },
  { id: 'community', label: 'Community' },
]

export type ThoughtDiscoveryFilter = 'all' | 'reflections' | 'advice' | 'masked' | 'voice_only' | 'nearby'

const THOUGHT_FILTERS: { id: ThoughtDiscoveryFilter; label: string; icon: string }[] = [
  { id: 'all', label: 'All Thoughts', icon: '✨' },
  { id: 'reflections', label: 'Reflections', icon: '💭' },
  { id: 'advice', label: 'Questions & Advice', icon: '💡' },
  { id: 'masked', label: 'Masked Musings', icon: '🎭' },
  { id: 'voice_only', label: 'Voice Whispers', icon: '🎙️' },
  { id: 'nearby', label: 'Tagged Places', icon: '📍' },
]

export default function FeedPage() {
  const supabase = createSupabaseBrowserClient()
  const [activeTab, setActiveTab] = useState<FeedMode>('for-you')
  const [activeMoodFilter, setActiveMoodFilter] = useState<ThoughtDiscoveryFilter>('all')
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [currentUserId, setCurrentUserId] = useState<string | undefined>()
  const [visibleCount, setVisibleCount] = useState(25)
  const [unreadNotifications, setUnreadNotifications] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const fetchSeqRef = useRef(0)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [menuOpen])

  useEffect(() => {
    let active = true
    async function loadUserAndNotifs() {
      const { data: { session } } = await supabase.auth.getSession()
      const user = session?.user
      if (user && active) {
        setCurrentUserId(user.id)
        const { count } = await supabase
          .from('notifications')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('is_read', false)
        if (active) setUnreadNotifications(count || 0)
      } else if (active) {
        setCurrentUserId(undefined)
        setUnreadNotifications(0)
      }
    }
    loadUserAndNotifs()

    const channel = supabase
      .channel('feed:notifications')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => {
        loadUserAndNotifs()
      })
      .subscribe()

    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [supabase])

  const fetchPosts = useCallback(async (isInitial = false) => {
    const seq = ++fetchSeqRef.current
    const cacheKey = `pv_feed_cache_v1_${activeTab}`

    // 1. Instant stale-while-revalidate hydration from localStorage
    let hasCached = false
    if (isInitial && typeof window !== 'undefined') {
      try {
        const rawCache = localStorage.getItem(cacheKey)
        if (rawCache) {
          const parsed = JSON.parse(rawCache)
          if (Array.isArray(parsed) && parsed.length > 0) {
            setPosts(parsed)
            setLoading(false)
            hasCached = true
          }
        }
      } catch {
        // ignore cache error
      }
    }

    if (isInitial && !hasCached) {
      setLoading(true)
    }

    try {
      // Read local session immediately (no extra auth round-trip waterfall)
      const { data: { session } } = await supabase.auth.getSession()
      const uid = session?.user?.id

      // 2. Fetch candidate posts (bounded) + user safety/context signals in parallel
      const buildPostsQuery = () => {
        let q = supabase
          .from('posts')
          .select('*, author:profiles(id, username, display_name, avatar_url), community:communities(id, name, slug, avatar_url, privacy)')
          .order('created_at', { ascending: false })
          .limit(40)
        if (activeTab === 'community') {
          q = q.not('community_id', 'is', null)
        }
        return q
      }

      const [postsRes, blocksRes, mutesRes, intersRes, membershipsRes, followsRes] = await Promise.all([
        buildPostsQuery(),
        uid ? supabase.from('user_blocks').select('blocked_id').eq('blocker_id', uid) : Promise.resolve({ data: [] as any[] }),
        uid ? supabase.from('user_mutes').select('muted_id').eq('muter_id', uid) : Promise.resolve({ data: [] as any[] }),
        uid ? supabase.from('feed_interactions').select('*').eq('user_id', uid).limit(100) : Promise.resolve({ data: [] as any[] }),
        uid ? supabase.from('community_members').select('community_id').eq('user_id', uid) : Promise.resolve({ data: [] as any[] }),
        activeTab === 'following' && uid
          ? supabase.from('follows').select('following_id').eq('follower_id', uid)
          : Promise.resolve({ data: [] as any[] }),
      ])

      if (seq !== fetchSeqRef.current) return

      let rawPosts = postsRes.data
      if (postsRes.error || !rawPosts) {
        console.warn('Feed query join notice, using fallback select:', postsRes.error?.message)
        let fallbackQuery = supabase
          .from('posts')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(40)
        if (activeTab === 'community') {
          fallbackQuery = fallbackQuery.not('community_id', 'is', null)
        }
        const fallbackRes = await fallbackQuery
        rawPosts = fallbackRes.data
      }

      if (activeTab === 'following' && uid && rawPosts) {
        const followingSet = new Set((followsRes.data ?? []).map((f: any) => f.following_id))
        followingSet.add(uid)
        rawPosts = rawPosts.filter((p: any) => followingSet.has(p.author_id))
      }

      const userBlocks = (blocksRes.data || []).map((b: any) => b.blocked_id)
      const userMutes = (mutesRes.data || []).map((m: any) => m.muted_id)
      const userInteractions = intersRes.data || []
      const userJoinedCommunityIds = (membershipsRes.data || []).map((m: any) => m.community_id)

      // 3. Process candidates through Moderation-First Feed Algorithm Engine
      const engineResult = FeedAlgorithmEngine.processAndRankFeed({
        rawPosts: rawPosts || [],
        userId: uid || '',
        mode: activeTab,
        userBlocks,
        userMutes,
        hiddenPostIds: [],
        userInteractions,
        userJoinedCommunityIds,
        limit: 20,
      })

      const data = engineResult.items
      if (seq !== fetchSeqRef.current) return

      if (data && data.length > 0) {
        const postIds = data.map((p) => p.id)
        const missingAuthorIds = Array.from(
          new Set(data.filter((p) => !p.author).map((p) => p.author_id))
        )

        // 4. Batch fetch all engagement counts, user state, missing profiles & view counts in ONE parallel burst
        const [profRes, likesRes, commentsRes, repostsRes, savedRes, viewsRes] = await Promise.all([
          missingAuthorIds.length > 0
            ? supabase.from('profiles').select('id, username, display_name, avatar_url').in('id', missingAuthorIds)
            : Promise.resolve({ data: [] as any[] }),
          supabase.from('likes').select('post_id, user_id').in('post_id', postIds),
          supabase.from('comments').select('post_id').in('post_id', postIds),
          supabase.from('reposts').select('post_id, user_id').in('post_id', postIds),
          uid
            ? supabase.from('saved_posts').select('post_id').eq('user_id', uid).in('post_id', postIds)
            : Promise.resolve({ data: [] as any[] }),
          Promise.resolve(supabase.rpc('get_post_view_counts', { p_post_ids: postIds })).catch(() => ({ data: null })),
        ])

        if (seq !== fetchSeqRef.current) return

        const profileMap = new Map((profRes.data ?? []).map((prof: any) => [prof.id, prof]))

        const likeCountMap = new Map<string, number>()
        const likedByMeSet = new Set<string>()
        for (const row of likesRes.data ?? []) {
          likeCountMap.set(row.post_id, (likeCountMap.get(row.post_id) ?? 0) + 1)
          if (uid && row.user_id === uid) likedByMeSet.add(row.post_id)
        }

        const commentCountMap = new Map<string, number>()
        for (const row of commentsRes.data ?? []) {
          commentCountMap.set(row.post_id, (commentCountMap.get(row.post_id) ?? 0) + 1)
        }

        const repostCountMap = new Map<string, number>()
        const repostedByMeSet = new Set<string>()
        for (const row of repostsRes.data ?? []) {
          repostCountMap.set(row.post_id, (repostCountMap.get(row.post_id) ?? 0) + 1)
          if (uid && row.user_id === uid) repostedByMeSet.add(row.post_id)
        }

        const savedByMeSet = new Set<string>((savedRes.data ?? []).map((row: any) => row.post_id))
        const viewCountMap = new Map<string, number>()
        if (Array.isArray(viewsRes?.data)) {
          for (const row of viewsRes.data as any[]) {
            viewCountMap.set(row.post_id, Number(row.view_count) || 0)
          }
        }

        const formatted: Post[] = data.map((p) => {
          const authorData = p.author || profileMap.get(p.author_id)
          const { content: cleanContent, imageUrls, audioUrl, videoUrl } = extractPostMediaAndCleanContent(
            p.content,
            p.image_urls,
            p.audio_url,
            p.video_url
          )

          return {
            id: p.id,
            authorId: p.author_id,
            author: p.is_masked
              ? {
                  id: '',
                  username: 'masked',
                  displayName: p.masked_persona || 'Masked Voice',
                  avatarUrl: null,
                }
              : {
                  id: authorData?.id || p.author_id,
                  username: authorData?.username || 'user',
                  displayName: authorData?.display_name || 'User',
                  avatarUrl: authorData?.avatar_url || null,
                },
            communityId: p.community_id || null,
            community: p.community && !Array.isArray(p.community) && p.community.id
              ? {
                  id: p.community.id,
                  name: p.community.name,
                  slug: p.community.slug,
                  avatarUrl: p.community.avatar_url,
                  privacy: p.community.privacy,
                }
              : null,
            content: cleanContent,
            imageUrls,
            audioUrl: audioUrl || p.audio_url || null,
            audioDuration: p.audio_duration || null,
            videoUrl: videoUrl || p.video_url || null,
            hashtags: [],
            likeCount: likeCountMap.get(p.id) ?? 0,
            commentCount: commentCountMap.get(p.id) ?? 0,
            repostCount: repostCountMap.get(p.id) ?? 0,
            viewCount: viewCountMap.get(p.id) ?? 0,
            isLikedByMe: likedByMeSet.has(p.id),
            isSavedByMe: savedByMeSet.has(p.id),
            isRepostedByMe: repostedByMeSet.has(p.id),
            isMasked: !!p.is_masked,
            maskedPersona: p.masked_persona || null,
            locationName: p.location_name || null,
            locationCity: p.location_city || null,
            locationCountry: p.location_country || null,
            locationPlaceId: p.location_place_id || null,
            locationLat: p.location_lat || null,
            locationLng: p.location_lng || null,
            createdAt: p.created_at,
            updatedAt: p.updated_at,
          }
        })

        setPosts(formatted)
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(cacheKey, JSON.stringify(formatted.slice(0, 15)))
          } catch {
            // ignore quota error
          }
        }
      } else {
        setPosts([])
      }
    } catch (err) {
      console.error('Fatal feed error:', err)
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false)
      }
    }
  }, [supabase, activeTab])

  useEffect(() => {
    fetchPosts(true)

    // Realtime listener for instant feed updates upon new post creation
    const channel = supabase
      .channel('public:feed_posts')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts' },
        () => {
          fetchPosts(false)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchPosts, supabase])

  function handleDeletePost(deletedId: string) {
    setPosts((prev) => prev.filter((p) => p.id !== deletedId))
  }

  // Filter posts based on the selected Thought Discovery Filter
  const filteredPosts = posts.filter((post) => {
    if (activeMoodFilter === 'all') return true
    if (activeMoodFilter === 'reflections') {
      return (
        !post.isMasked &&
        !post.audioUrl &&
        post.content &&
        !post.content.includes('?') &&
        post.content.length > 35
      )
    }
    if (activeMoodFilter === 'advice') {
      return (
        post.content &&
        (post.content.includes('?') ||
          /advice|help|opinion|thoughts\?|recommend/i.test(post.content))
      )
    }
    if (activeMoodFilter === 'masked') {
      return !!post.isMasked
    }
    if (activeMoodFilter === 'voice_only') {
      return !!post.audioUrl
    }
    if (activeMoodFilter === 'nearby') {
      return !!post.locationName
    }
    return true
  })

  return (
    <div className="space-y-3 max-w-xl mx-auto pb-12">
      {/* ── 1. Top Frosted Glass Header ── */}
      <header className="sticky top-2 z-30 rounded-2xl bg-white/85 dark:bg-[#111119]/85 backdrop-blur-xl border border-gray-200/70 dark:border-white/[0.08] shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] transition-colors">
        <div className="relative flex items-center justify-between px-3 py-2.5 sm:px-4 sm:py-3 min-h-[52px]">
          {/* Left: Create (+) icon button */}
          <div className="flex items-center z-10">
            <Link
              href="/create"
              aria-label="Create post"
              title="Create"
              className="p-2 rounded-full text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-800 active:scale-95 transition-transform flex items-center justify-center"
            >
              <Plus size={22} strokeWidth={2.4} />
            </Link>
          </div>

          {/* Center: PRIVATE VOICES perfectly centered */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <Link
              href="/feed"
              className="pointer-events-auto font-black text-sm sm:text-base tracking-widest uppercase text-gray-950 dark:text-white select-none hover:opacity-90 transition-opacity"
            >
              PRIVATE VOICES
            </Link>
          </div>

          {/* Right: Unified top-right menu button */}
          <div className="relative z-10" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              title="Menu"
              className="p-2 rounded-full text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-800 active:scale-95 transition-all relative flex items-center justify-center"
            >
              <Menu size={22} strokeWidth={2.2} />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[9px] h-[9px] px-0.5 bg-brand-600 rounded-full ring-2 ring-white dark:ring-slate-900 animate-pulse" />
              )}
            </button>

            {/* Dropdown menu */}
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 rounded-2xl bg-white/95 dark:bg-[#151520]/95 backdrop-blur-xl border border-gray-200/80 dark:border-white/10 shadow-2xl py-2 z-50 animate-in fade-in zoom-in-95 duration-150 origin-top-right focus:outline-none"
              >
                {/* 1. Notifications (bell icon) */}
                <Link
                  href="/notifications"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center justify-between px-3.5 py-2.5 mx-1.5 rounded-xl text-xs sm:text-sm font-semibold text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                      <Bell size={17} strokeWidth={2.2} />
                    </div>
                    <span>Notifications</span>
                  </div>
                  {unreadNotifications > 0 && (
                    <span className="px-2 py-0.5 text-[10px] font-bold text-white bg-brand-600 rounded-full">
                      {unreadNotifications > 99 ? '99+' : unreadNotifications}
                    </span>
                  )}
                </Link>

                {/* 2. Spaces (radio icon) */}
                <Link
                  href="/spaces"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-3 px-3.5 py-2.5 mx-1.5 rounded-xl text-xs sm:text-sm font-semibold text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <div className="w-8 h-8 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                    <Radio size={17} strokeWidth={2.2} />
                  </div>
                  <span>Spaces</span>
                </Link>

                {/* 3. Communities (users icon) */}
                <Link
                  href="/communities"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center justify-between px-3.5 py-2.5 mx-1.5 rounded-xl text-xs sm:text-sm font-semibold text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <Users size={17} strokeWidth={2.2} />
                    </div>
                    <span>Communities</span>
                  </div>
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* ── 2. X-Style 'For You' / 'Following' Sub-Header Tabs ── */}
        <div className="flex border-t border-gray-100 dark:border-slate-800/80 overflow-x-auto scrollbar-none">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id as FeedMode)
                  setVisibleCount(25)
                }}
                className={`flex-1 py-3 px-3 text-sm font-semibold transition-colors relative whitespace-nowrap cursor-pointer text-center select-none ${
                  isActive
                    ? 'text-gray-900 dark:text-white font-bold'
                    : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-50/50 dark:hover:bg-slate-800/40'
                }`}
              >
                <span>{tab.label}</span>
                {isActive && (
                  <span className="absolute bottom-0 inset-x-4 sm:inset-x-8 h-1 rounded-full bg-brand-600 shadow-xs" />
                )}
              </button>
            )
          })}
        </div>
      </header>

      {/* ── 3. Stories Tray ── */}
      <div className="card py-2.5 px-2.5">
        <StoriesTray />
      </div>

      {/* ── 4. Daily Thought Starter (Sparking Authentic Perspectives) ── */}
      <DailyThoughtStarter />

      {/* ── 5. Thought Discovery & Mindset Filters ── */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 pt-1 scrollbar-none px-1">
        {THOUGHT_FILTERS.map((filter) => {
          const isSelected = activeMoodFilter === filter.id
          return (
            <button
              key={filter.id}
              onClick={() => {
                setActiveMoodFilter(filter.id)
                setVisibleCount(25)
              }}
              className={isSelected ? 'pill-chip-active' : 'pill-chip'}
            >
              <span>{filter.icon}</span>
              <span>{filter.label}</span>
            </button>
          )
        })}
      </div>

      {/* 4. Feed Content */}
      {loading ? (
        <div className="space-y-3.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card p-5 space-y-3.5 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-gray-200/80 dark:bg-white/[0.08]" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3 w-28 rounded-full bg-gray-200/80 dark:bg-white/[0.08]" />
                  <div className="h-2.5 w-20 rounded-full bg-gray-100 dark:bg-white/[0.05]" />
                </div>
              </div>
              <div className="space-y-2">
                <div className="h-3 w-full rounded-full bg-gray-200/70 dark:bg-white/[0.07]" />
                <div className="h-3 w-4/5 rounded-full bg-gray-100 dark:bg-white/[0.05]" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="space-y-4">
          <div className="card p-12 text-center bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl">
            <div className="text-4xl mb-3">
              {THOUGHT_FILTERS.find((f) => f.id === activeMoodFilter)?.icon || '✨'}
            </div>
            <h2 className="font-bold text-gray-900 dark:text-white mb-1 text-sm">
              No matching {THOUGHT_FILTERS.find((f) => f.id === activeMoodFilter)?.label || 'posts'}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xs mx-auto">
              {activeMoodFilter === 'all'
                ? 'Follow more people to fill your feed or discover interesting voices below.'
                : 'Try choosing another mindset filter above or post the first thought in this category.'}
            </p>
            {activeMoodFilter !== 'all' && (
              <button
                onClick={() => setActiveMoodFilter('all')}
                className="mt-3 inline-flex items-center px-3 py-1.5 rounded-xl bg-brand-50 dark:bg-slate-800 text-brand-600 dark:text-brand-400 font-semibold text-xs hover:bg-brand-100 transition-colors"
              >
                Clear Filter
              </button>
            )}
          </div>
          <PeopleYouMayKnow currentUserId={currentUserId} variant="carousel" />
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredPosts.slice(0, visibleCount).map((post, idx) => (
            <React.Fragment key={post.id}>
              <PostCard
                post={post}
                currentUserId={currentUserId}
                onDelete={handleDeletePost}
              />
              {idx === 2 && (
                <PeopleYouMayKnow
                  currentUserId={currentUserId}
                  variant="carousel"
                  onFollowChange={() => {
                    if (activeTab === 'following') {
                      fetchPosts(false)
                    }
                  }}
                />
              )}
            </React.Fragment>
          ))}

          {/* ── 'See More' Progressive Batch Loading ── */}
          {filteredPosts.length > visibleCount && (
            <div className="pt-2 pb-6 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 25)}
                className="w-full py-3.5 px-6 rounded-2xl card hover:border-brand-500/40 text-gray-900 dark:text-gray-100 font-bold text-sm transition-all hover:scale-[1.005] active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer group"
              >
                <span>See more posts</span>
                <span className="text-xs text-gray-400 font-normal">
                  ({filteredPosts.length - visibleCount} more available)
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

