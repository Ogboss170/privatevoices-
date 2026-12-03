import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  ScrollView,
} from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useFocusEffect } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { colors } from '../../constants/colors'
import { MobilePostCard } from '../../components/MobilePostCard'
import { HomeHeader } from '../../components/HomeHeader'
import { StoriesTray } from '../../components/StoriesTray'
import { MobileThoughtStarter } from '../../components/MobileThoughtStarter'
import { SkeletonCard } from '../../components/SkeletonCard'
import { PublicProfileModal } from '../../components/PublicProfileModal'
import type { Post } from '@private-voices/shared'
import { extractPostMediaAndCleanContent } from '@private-voices/shared'
import { useTheme } from '../../context/ThemeContext'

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
  { id: 'advice', label: 'Advice & Questions', icon: '💡' },
  { id: 'masked', label: 'Masked Musings', icon: '🎭' },
  { id: 'voice_only', label: 'Voice Whispers', icon: '🎙️' },
  { id: 'nearby', label: 'Tagged Places', icon: '📍' },
]

export default function HomeScreen() {
  const { colors: themeColors } = useTheme()
  const [activeTab, setActiveTab] = useState('for-you')
  const [activeMoodFilter, setActiveMoodFilter] = useState<ThoughtDiscoveryFilter>('all')
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string | undefined>()
  const [selectedProfileTarget, setSelectedProfileTarget] = useState<{ userId?: string; username?: string } | null>(null)
  const fetchSeqRef = useRef(0)
  const lastFetchedAtRef = useRef<number>(0)

  const fetchPosts = useCallback(async (isInitial = false) => {
    const seq = ++fetchSeqRef.current
    const cacheKey = `pv_mobile_feed_cache_v1_${activeTab}`

    // 1. Instant stale-while-revalidate hydration from AsyncStorage
    let hasCached = false
    if (isInitial) {
      try {
        const cachedRaw = await AsyncStorage.getItem(cacheKey)
        if (cachedRaw && seq === fetchSeqRef.current) {
          const parsed = JSON.parse(cachedRaw)
          if (Array.isArray(parsed) && parsed.length > 0) {
            setPosts(parsed)
            setLoading(false)
            hasCached = true
          }
        }
      } catch {
        // ignore cache error
      }
      if (!hasCached && seq === fetchSeqRef.current) {
        setLoading(true)
      }
    }

    try {
      // Read local session immediately (avoids extra network getUser waterfall)
      const { data: { session } } = await supabase.auth.getSession()
      const uid = session?.user?.id
      setCurrentUserId(uid)

      // 2. Bounded posts query + follows (if needed) in parallel
      const buildPostsQuery = () => {
        let q = supabase
          .from('posts')
          .select('*, author:profiles(id, username, display_name, avatar_url), community:communities(id, name, slug, avatar_url, privacy)')
          .order('created_at', { ascending: false })
          .limit(25)
        if (activeTab === 'community') {
          q = q.not('community_id', 'is', null)
        }
        return q
      }

      const [postsRes, followsRes] = await Promise.all([
        buildPostsQuery(),
        activeTab === 'following' && uid
          ? supabase.from('follows').select('following_id').eq('follower_id', uid)
          : Promise.resolve({ data: [] as any[] }),
      ])

      if (seq !== fetchSeqRef.current) return

      let data = postsRes.data
      if (postsRes.error || !data) {
        console.warn('Mobile feed query notice, using fallback select:', postsRes.error?.message)
        let fallbackQuery = supabase
          .from('posts')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(25)
        if (activeTab === 'community') {
          fallbackQuery = fallbackQuery.not('community_id', 'is', null)
        }
        const fallbackRes = await fallbackQuery
        data = fallbackRes.data
      }

      if (activeTab === 'following' && uid && data) {
        const followingSet = new Set((followsRes.data ?? []).map((f: any) => f.following_id))
        followingSet.add(uid)
        data = data.filter((p: any) => followingSet.has(p.author_id))
      }

      if (data && data.length > 0) {
        const postIds = data.map((p: any) => p.id)
        const missingAuthorIds = Array.from(
          new Set(data.filter((p: any) => !p.author).map((p: any) => p.author_id))
        )

        // 3. Batch fetch engagement counts, user interaction state, missing profiles & views in parallel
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

        const formatted: Post[] = data.map((p: any) => {
          const authorData = p.author || profileMap.get(p.author_id)
          const { content: cleanContent, imageUrls } = extractPostMediaAndCleanContent(p.content, p.image_urls)

          return {
            id: p.id,
            authorId: p.author_id,
            author: {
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
        lastFetchedAtRef.current = Date.now()
        AsyncStorage.setItem(cacheKey, JSON.stringify(formatted.slice(0, 15))).catch(() => {})
      } else {
        setPosts([])
        lastFetchedAtRef.current = Date.now()
      }
    } catch (err) {
      console.error('Fatal mobile feed error:', err)
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [activeTab])

  // Refresh in background when returning to tab if stale (> 15s)
  useFocusEffect(
    useCallback(() => {
      if (lastFetchedAtRef.current > 0 && Date.now() - lastFetchedAtRef.current > 15000) {
        fetchPosts(false)
      }
    }, [fetchPosts])
  )

  useEffect(() => {
    fetchPosts(true)

    // Realtime listener for instant feed updates
    const channel = supabase
      .channel('mobile:feed_posts')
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
  }, [fetchPosts])

  const handleRefresh = () => {
    setRefreshing(true)
    fetchPosts()
  }

  function handleDeletePost(deletedId: string) {
    setPosts((prev) => prev.filter((p) => p.id !== deletedId))
  }

  const renderFeedHeader = () => (
    <View>
      {/* ＋ Create   PRIVATE VOICES   🔔 — Scrollable with feed */}
      <HomeHeader currentUserId={currentUserId} />

      {/* 24-Hour Stories Tray */}
      <StoriesTray />

      {/* Daily Thought Starter reflection banner */}
      <MobileThoughtStarter />

      {/* Tab filter bar */}
      <View style={[styles.tabRow, { backgroundColor: themeColors.surface, borderBottomColor: themeColors.surfaceBorder, marginBottom: 12 }]}>
        {TABS.map((tab) => (
          <TouchableOpacity
            key={tab.id}
            onPress={() => setActiveTab(tab.id)}
            style={[styles.tab, activeTab === tab.id && styles.tabActive]}
          >
            <Text
              style={[
                styles.tabText,
                { color: activeTab === tab.id ? colors.brand : themeColors.textSecondary },
                activeTab === tab.id && styles.tabTextActive,
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Thought Discovery & Mindset Filters */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 10, gap: 8 }}
      >
        {THOUGHT_FILTERS.map((filter) => {
          const isSelected = activeMoodFilter === filter.id
          return (
            <TouchableOpacity
              key={filter.id}
              onPress={() => setActiveMoodFilter(filter.id)}
              style={[
                styles.moodChip,
                {
                  backgroundColor: isSelected ? colors.brand : themeColors.surface,
                  borderColor: isSelected ? colors.brand : themeColors.surfaceBorder,
                },
              ]}
            >
              <Text style={{ fontSize: 13 }}>{filter.icon}</Text>
              <Text
                style={[
                  styles.moodChipText,
                  { color: isSelected ? '#ffffff' : themeColors.textPrimary },
                ]}
              >
                {filter.label}
              </Text>
            </TouchableOpacity>
          )
        })}
      </ScrollView>
    </View>
  )

  const filteredPosts = posts.filter((post) => {
    if (activeMoodFilter === 'all') return true
    if (activeMoodFilter === 'reflections') {
      return (
        !post.isMasked &&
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
      return (
        post.content?.includes('🎙️') ||
        post.content?.includes('Voice Whisper')
      )
    }
    if (activeMoodFilter === 'nearby') {
      return !!post.locationName
    }
    return true
  })

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      <FlatList
        data={loading ? [] : filteredPosts}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderFeedHeader}
        renderItem={({ item }) => (
          <View style={styles.postCardWrapper}>
            <MobilePostCard
              post={item}
              currentUserId={currentUserId}
              onDelete={handleDeletePost}
              onPressAuthor={(authorId) => setSelectedProfileTarget({ userId: authorId })}
              onPressMention={(username) => setSelectedProfileTarget({ username })}
            />
          </View>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={styles.skeletonList}>
              <SkeletonCard type="post" />
              <SkeletonCard type="post" />
              <SkeletonCard type="post" />
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyEmoji}>✨</Text>
              <Text style={[styles.emptyTitle, { color: themeColors.textPrimary }]}>No posts yet</Text>
              <Text style={[styles.emptyBody, { color: themeColors.textSecondary }]}>
                Be the first to share your thoughts, or follow more people to fill your feed.
              </Text>
            </View>
          )
        }
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.brand}
          />
        }
      />

      {/* Public Profile Modal */}
      {selectedProfileTarget && (
        <PublicProfileModal
          visible={!!selectedProfileTarget}
          userId={selectedProfileTarget.userId}
          username={selectedProfileTarget.username}
          currentUserId={currentUserId}
          onClose={() => setSelectedProfileTarget(null)}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.gray50 },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray200,
    paddingHorizontal: 16,
  },
  tab: {
    paddingVertical: 12,
    marginRight: 20,
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: colors.brand,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.gray500,
  },
  tabTextActive: {
    color: colors.brand,
    fontWeight: '700',
  },
  moodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  moodChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingVertical: 48 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.gray900, marginBottom: 8 },
  emptyBody: { fontSize: 14, color: colors.gray500, textAlign: 'center', lineHeight: 20 },
  listContent: { paddingBottom: 100 },
  postCardWrapper: { paddingHorizontal: 16 },
  skeletonList: { padding: 16 },
})

