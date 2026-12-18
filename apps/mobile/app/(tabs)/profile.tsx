import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  ScrollView,
  Share,
} from 'react-native'
import { Edit3, Lock, LogOut, Settings, Bookmark, LayoutGrid, Play, Repeat, UserCheck, Camera } from 'lucide-react-native'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { colors } from '../../constants/colors'
import { EditProfileModal } from '../../components/EditProfileModal'
import { FollowListModal } from '../../components/FollowListModal'
import { MobilePostCard } from '../../components/MobilePostCard'
import { PublicProfileModal } from '../../components/PublicProfileModal'
import { UserBadgesRow } from '../../components/PlatformBadge'
import type { Post } from '@private-voices/shared'
import { extractPostMediaAndCleanContent } from '@private-voices/shared'
import type { User } from '@supabase/supabase-js'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../../context/ThemeContext'

export default function ProfileScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { colors: themeColors } = useTheme()
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<{
    display_name: string
    username: string
    bio: string | null
    avatar_url: string | null
    is_private: boolean
  } | null>(null)
  const [userBadges, setUserBadges] = useState<string[]>([])
  const [stats, setStats] = useState({ followerCount: 0, followingCount: 0, postCount: 0 })
  const [activeTab, setActiveTab] = useState<'posts' | 'voices' | 'reposts' | 'tagged' | 'saved'>('posts')
  const [posts, setPosts] = useState<Post[]>([])
  const [savedPosts, setSavedPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [editModalVisible, setEditModalVisible] = useState(false)
  const [followModalVisible, setFollowModalVisible] = useState(false)
  const [followModalTab, setFollowModalTab] = useState<'followers' | 'following'>('followers')
  const [selectedProfileTarget, setSelectedProfileTarget] = useState<{ userId?: string; username?: string } | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user)
      if (data.user) fetchProfileData(data.user.id)
    })
  }, [])

  async function fetchProfileData(userId: string) {
    const { data: prof } = await supabase
      .from('profiles')
      .select('display_name, username, bio, avatar_url, is_private')
      .eq('id', userId)
      .single()

    const [{ count: followerCount }, { count: followingCount }, { count: postCount }] = await Promise.all([
      supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', userId),
      supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', userId),
      supabase.from('posts').select('*', { count: 'exact', head: true }).eq('author_id', userId).or('is_masked.is.null,is_masked.eq.false'),
    ])

    setProfile(prof)
    setStats({
      followerCount: followerCount ?? 0,
      followingCount: followingCount ?? 0,
      postCount: postCount ?? 0,
    })

    try {
      const { data: bData } = await supabase
        .from('user_badges')
        .select('badge_id')
        .eq('user_id', userId)
        .is('revoked_at', null)

      if (bData) {
        setUserBadges(bData.map((b) => b.badge_id))
      }
    } catch {
      // Safe fallback
    }

    const { data: myPosts } = await supabase
      .from('posts')
      .select('*, author:profiles!posts_author_id_fkey(id, username, display_name, avatar_url)')
      .eq('author_id', userId)
      .or('is_masked.is.null,is_masked.eq.false')
      .order('created_at', { ascending: false })

    if (myPosts) {
      const postIds = myPosts.map((p: any) => p.id)
      const [likesRes, commentsRes, myLikesRes, mySavesRes] =
        postIds.length > 0
          ? await Promise.all([
              supabase.from('likes').select('post_id').in('post_id', postIds),
              supabase.from('comments').select('post_id').in('post_id', postIds),
              supabase.from('likes').select('post_id').eq('user_id', userId).in('post_id', postIds),
              supabase.from('saved_posts').select('post_id').eq('user_id', userId).in('post_id', postIds),
            ])
          : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }]

      const likeCountMap = new Map<string, number>()
      for (const r of likesRes.data ?? []) likeCountMap.set(r.post_id, (likeCountMap.get(r.post_id) ?? 0) + 1)
      const commentCountMap = new Map<string, number>()
      for (const r of commentsRes.data ?? []) commentCountMap.set(r.post_id, (commentCountMap.get(r.post_id) ?? 0) + 1)
      const myLikedSet = new Set((myLikesRes.data ?? []).map((r: any) => r.post_id))
      const mySavedSet = new Set((mySavesRes.data ?? []).map((r: any) => r.post_id))

      const formatted: Post[] = myPosts.map((p: any) => {
        const { content: cleanContent, imageUrls, audioUrl, videoUrl } = extractPostMediaAndCleanContent(
          p.content,
          p.image_urls,
          null,
          p.video_url
        )
        return {
          id: p.id,
          authorId: p.author_id,
          author: {
            id: p.author?.id || p.author_id,
            username: p.author?.username || 'user',
            displayName: p.author?.display_name || 'User',
            avatarUrl: p.author?.avatar_url || null,
          },
          content: cleanContent,
          imageUrls,
          audioUrl: audioUrl || null,
          videoUrl: videoUrl || p.video_url || null,
          videoMeta: p.video_meta || null,
          hashtags: [],
          likeCount: likeCountMap.get(p.id) ?? 0,
          commentCount: commentCountMap.get(p.id) ?? 0,
          repostCount: 0,
          isLikedByMe: myLikedSet.has(p.id),
          isSavedByMe: mySavedSet.has(p.id),
          isRepostedByMe: false,
          createdAt: p.created_at,
          updatedAt: p.updated_at,
        }
      })
      setPosts(formatted)
    }

    // Fetch user saved posts
    const { data: savedRows } = await supabase
      .from('saved_posts')
      .select('post_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (savedRows && savedRows.length > 0) {
      const savedPostIds = savedRows.map((r) => r.post_id)
      const pubSaved = await supabase
        .from('posts_public')
        .select('*')
        .in('id', savedPostIds)

      let rawSavedPosts: any[] | null = pubSaved.data
      if (pubSaved.error) {
        const fallbackRes = await supabase.from('posts').select('*').in('id', savedPostIds)
        rawSavedPosts = (fallbackRes.data ?? []).map((p: any) =>
          p.is_masked ? { ...p, author_id: null } : p
        )
      }

      if (rawSavedPosts) {
        const authorIds = Array.from(
          new Set(rawSavedPosts.filter((p) => !p.is_masked && p.author_id).map((p) => p.author_id))
        )
        const orderedSaved = savedPostIds
          .map((id) => rawSavedPosts.find((p: any) => p.id === id))
          .filter(Boolean) as any[]
        const orderedIds = orderedSaved.map((p) => p.id)

        const [profRes, sLikesRes, sCommentsRes, sMyLikesRes] = await Promise.all([
          authorIds.length > 0
            ? supabase.from('profiles').select('id, username, display_name, avatar_url').in('id', authorIds)
            : Promise.resolve({ data: [] as any[] }),
          orderedIds.length > 0
            ? supabase.from('likes').select('post_id').in('post_id', orderedIds)
            : Promise.resolve({ data: [] as any[] }),
          orderedIds.length > 0
            ? supabase.from('comments').select('post_id').in('post_id', orderedIds)
            : Promise.resolve({ data: [] as any[] }),
          orderedIds.length > 0
            ? supabase.from('likes').select('post_id').eq('user_id', userId).in('post_id', orderedIds)
            : Promise.resolve({ data: [] as any[] }),
        ])

        const profileMap = new Map((profRes.data ?? []).map((prof: any) => [prof.id, prof]))
        const sLikeMap = new Map<string, number>()
        for (const r of sLikesRes.data ?? []) sLikeMap.set(r.post_id, (sLikeMap.get(r.post_id) ?? 0) + 1)
        const sCommentMap = new Map<string, number>()
        for (const r of sCommentsRes.data ?? []) sCommentMap.set(r.post_id, (sCommentMap.get(r.post_id) ?? 0) + 1)
        const sMyLikeSet = new Set((sMyLikesRes.data ?? []).map((r: any) => r.post_id))

        const formattedSaved: Post[] = orderedSaved.map((p) => {
          const authorObj = !p.is_masked && p.author_id ? profileMap.get(p.author_id) : null
          const { content: cleanContent, imageUrls, audioUrl, videoUrl } = extractPostMediaAndCleanContent(
            p.content,
            p.image_urls,
            null,
            p.video_url
          )
          return {
            id: p.id,
            authorId: p.is_masked ? null : p.author_id,
            author: p.is_masked
              ? {
                  id: 'masked',
                  username: 'masked',
                  displayName: p.masked_persona || 'Masked Voice',
                  avatarUrl: null,
                }
              : {
                  id: authorObj?.id || p.author_id,
                  username: authorObj?.username || 'user',
                  displayName: authorObj?.display_name || 'User',
                  avatarUrl: authorObj?.avatar_url || null,
                },
            isMasked: !!p.is_masked,
            maskedPersona: p.masked_persona || null,
            content: cleanContent,
            imageUrls,
            audioUrl: audioUrl || null,
            videoUrl: videoUrl || p.video_url || null,
            videoMeta: p.video_meta || null,
            hashtags: [],
            likeCount: sLikeMap.get(p.id) ?? 0,
            commentCount: sCommentMap.get(p.id) ?? 0,
            repostCount: 0,
            isLikedByMe: sMyLikeSet.has(p.id),
            isSavedByMe: true,
            isRepostedByMe: false,
            createdAt: p.created_at,
            updatedAt: p.updated_at,
          }
        })
        setSavedPosts(formattedSaved)
      }
    } else {
      setSavedPosts([])
    }

    setLoading(false)
  }

  function handleSignOut() {
    Alert.alert('Sign out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () => supabase.auth.signOut(),
      },
    ])
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.brand} size="large" />
      </View>
    )
  }

  return (
    <ScrollView style={[styles.container, { backgroundColor: themeColors.background }]} contentContainerStyle={styles.scrollContent}>
      {/* Top Header Bar with Settings Gear Icon */}
      <View style={[styles.topHeaderBar, { paddingTop: insets.top + 8 }]}>
        <Text style={[styles.headerTitle, { color: themeColors.textPrimary }]}>Profile</Text>
        <TouchableOpacity
          style={[styles.settingsBtn, { backgroundColor: themeColors.surfaceBorder }]}
          onPress={() => router.push('/settings' as any)}
          accessibilityLabel="Settings"
          accessibilityRole="button"
        >
          <Settings size={22} color={themeColors.textPrimary} />
        </TouchableOpacity>
      </View>
      {/* Avatar */}
      <TouchableOpacity style={styles.avatarWrapper} onPress={() => setEditModalVisible(true)} activeOpacity={0.85}>
        <View style={styles.avatarCircle}>
          {profile?.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatarImg} />
          ) : (
            <Text style={styles.avatarLetter}>
              {profile?.display_name?.charAt(0)?.toUpperCase() ?? '?'}
            </Text>
          )}
        </View>
        <View style={styles.cameraBadge}>
          <Camera size={14} color="#ffffff" />
        </View>
      </TouchableOpacity>

      {/* Name & Username */}
      <View style={styles.nameGroup}>
        <View style={styles.row}>
          <Text style={[styles.displayName, { color: themeColors.textPrimary }]}>{profile?.display_name}</Text>
          <UserBadgesRow badges={userBadges} size={16} />
          {profile?.is_private && <Lock size={16} color={colors.brand} />}
        </View>
        <Text style={[styles.username, { color: themeColors.textMuted }]}>@{profile?.username}</Text>
      </View>

      {/* Bio */}
      {profile?.bio && <Text style={[styles.bio, { color: themeColors.textSecondary }]}>{profile.bio}</Text>}

      {/* Edit Profile Action Button */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={[styles.editBtn, { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder }]}
          onPress={() => setEditModalVisible(true)}
          activeOpacity={0.8}
        >
          <Edit3 size={15} color={themeColors.textPrimary} />
          <Text style={[styles.editBtnText, { color: themeColors.textPrimary }]}>Edit Profile & Photo</Text>
        </TouchableOpacity>
      </View>

      {/* Inline Privacy Controls (Privacy as a Product Feature) */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          paddingHorizontal: 16,
          marginBottom: 12,
        }}
      >
        <TouchableOpacity
          onPress={async () => {
            if (!profile || !user?.id) return
            const nextPrivate = !profile.is_private
            setProfile((prev) => (prev ? { ...prev, is_private: nextPrivate } : prev))
            await supabase.from('profiles').update({ is_private: nextPrivate }).eq('id', user.id)
          }}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderRadius: 12,
            backgroundColor: profile?.is_private ? '#fef3c7' : '#d1fae5',
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: '700', color: profile?.is_private ? '#92400e' : '#065f46' }}>
            Profile: {profile?.is_private ? 'Private' : 'Public'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push('/settings' as any)}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderRadius: 12,
            backgroundColor: themeColors.surface,
            borderWidth: 1,
            borderColor: themeColors.surfaceBorder,
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: '700', color: themeColors.textPrimary }}>
            Whispers, Data &amp; Privacy
          </Text>
        </TouchableOpacity>
      </View>

      {/* Stats */}
      <View style={[styles.statsRow, { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder }]}>
        <View style={styles.stat}>
          <Text style={[styles.statNumber, { color: themeColors.textPrimary }]}>{stats.postCount}</Text>
          <Text style={[styles.statLabel, { color: themeColors.textMuted }]}>posts</Text>
        </View>
        <TouchableOpacity
          style={styles.stat}
          onPress={() => {
            setFollowModalTab('followers')
            setFollowModalVisible(true)
          }}
        >
          <Text style={[styles.statNumber, { color: themeColors.textPrimary }]}>{stats.followerCount}</Text>
          <Text style={[styles.statLabel, { color: themeColors.textMuted }]}>followers</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.stat}
          onPress={() => {
            setFollowModalTab('following')
            setFollowModalVisible(true)
          }}
        >
          <Text style={[styles.statNumber, { color: themeColors.textPrimary }]}>{stats.followingCount}</Text>
          <Text style={[styles.statLabel, { color: themeColors.textMuted }]}>following</Text>
        </TouchableOpacity>
      </View>

      {/* Anonymous Whisper Link Card */}
      {profile && (
        <View style={styles.whisperLinkCard}>
          <View style={styles.whisperLinkHeader}>
            <Text style={styles.whisperIcon}>🤫</Text>
            <Text style={styles.whisperTitle}>Your Anonymous Whisper Link</Text>
          </View>
          <Text style={styles.whisperSubtitle}>
            Let people send you anonymous messages. Share on WhatsApp, Instagram, X, or your bio.
          </Text>
          <View style={styles.whisperUrlRow}>
            <Text style={styles.whisperUrlText} numberOfLines={1}>
              privatevoices.app/w/@{profile.username}
            </Text>
            <TouchableOpacity
              style={styles.shareBtn}
              onPress={() => {
                const url = `https://privatevoices.app/w/@${profile.username}`
                Share.share({
                  title: `Send an Anonymous Whisper to ${profile.display_name}`,
                  message: `Send me an anonymous Whisper on Private Voices: ${url}`,
                  url,
                })
              }}
            >
              <Text style={styles.shareBtnText}>Share Link</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 4-Tab Content Navigation: Posts | Voices | Reposts | Tagged */}
      <View style={[styles.tabBar, { borderBottomColor: themeColors.surfaceBorder }]}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'posts' && styles.tabButtonActive]}
          onPress={() => setActiveTab('posts')}
          activeOpacity={0.7}
          accessibilityLabel="Posts"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'posts' }}
        >
          <LayoutGrid
            size={22}
            color={activeTab === 'posts' ? colors.brand : themeColors.textMuted}
            strokeWidth={activeTab === 'posts' ? 2.4 : 1.8}
          />
          {activeTab === 'posts' && <View style={styles.activeIndicator} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'voices' && styles.tabButtonActive]}
          onPress={() => setActiveTab('voices')}
          activeOpacity={0.7}
          accessibilityLabel="Voices"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'voices' }}
        >
          <Play
            size={22}
            color={activeTab === 'voices' ? colors.brand : themeColors.textMuted}
            strokeWidth={activeTab === 'voices' ? 2.4 : 1.8}
            fill={activeTab === 'voices' ? colors.brand : 'none'}
          />
          {activeTab === 'voices' && <View style={styles.activeIndicator} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'reposts' && styles.tabButtonActive]}
          onPress={() => setActiveTab('reposts')}
          activeOpacity={0.7}
          accessibilityLabel="Reposts"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'reposts' }}
        >
          <Repeat
            size={22}
            color={activeTab === 'reposts' ? colors.brand : themeColors.textMuted}
            strokeWidth={activeTab === 'reposts' ? 2.4 : 1.8}
          />
          {activeTab === 'reposts' && <View style={styles.activeIndicator} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'tagged' && styles.tabButtonActive]}
          onPress={() => setActiveTab('tagged')}
          activeOpacity={0.7}
          accessibilityLabel="Tagged"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'tagged' }}
        >
          <UserCheck
            size={22}
            color={activeTab === 'tagged' ? colors.brand : themeColors.textMuted}
            strokeWidth={activeTab === 'tagged' ? 2.4 : 1.8}
          />
          {activeTab === 'tagged' && <View style={styles.activeIndicator} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'saved' && styles.tabButtonActive]}
          onPress={() => setActiveTab('saved')}
          activeOpacity={0.7}
          accessibilityLabel="Saved Bookmarks"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'saved' }}
        >
          <Bookmark
            size={22}
            color={activeTab === 'saved' ? colors.brand : themeColors.textMuted}
            strokeWidth={activeTab === 'saved' ? 2.4 : 1.8}
            fill={activeTab === 'saved' ? colors.brand : 'none'}
          />
          {activeTab === 'saved' && <View style={styles.activeIndicator} />}
        </TouchableOpacity>
      </View>

      {/* Tab Content */}
      {activeTab === 'posts' && (
        posts.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No Voices Yet</Text>
            <Text style={styles.emptyText}>You haven't posted anything yet. Speak freely!</Text>
          </View>
        ) : (
          <View style={styles.postsList}>
            {posts.map((item) => (
              <MobilePostCard
                key={item.id}
                post={item}
                currentUserId={user?.id}
                onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                onPressAuthor={(authorId) => setSelectedProfileTarget({ userId: authorId })}
                onPressMention={(username) => setSelectedProfileTarget({ username })}
                onToggleSave={(id, isSaved) => {
                  if (!isSaved) {
                    setSavedPosts((prev) => prev.filter((p) => p.id !== id))
                  } else {
                    const postToAdd = posts.find((p) => p.id === id)
                    if (postToAdd) setSavedPosts((prev) => [postToAdd, ...prev])
                  }
                }}
              />
            ))}
          </View>
        )
      )}

      {activeTab === 'voices' && (() => {
        const voicePosts = posts.filter(
          (p) =>
            p.content?.includes('🎙️') ||
            p.content?.includes('audio') ||
            (p as any).audio_url ||
            (p as any).media_type === 'audio'
        )
        return voicePosts.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandLight, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
              <Play size={24} color={colors.brand} fill={colors.brand} />
            </View>
            <Text style={styles.emptyTitle}>No Voices Recorded</Text>
            <Text style={styles.emptyText}>Audio whispers and voice notes you record will appear here.</Text>
          </View>
        ) : (
          <View style={styles.postsList}>
            {voicePosts.map((item) => (
              <MobilePostCard
                key={item.id}
                post={item}
                currentUserId={user?.id}
                onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                onPressAuthor={(authorId) => setSelectedProfileTarget({ userId: authorId })}
                onPressMention={(username) => setSelectedProfileTarget({ username })}
                onToggleSave={(id, isSaved) => {
                  if (!isSaved) {
                    setSavedPosts((prev) => prev.filter((p) => p.id !== id))
                  }
                }}
              />
            ))}
          </View>
        )
      })()}

      {activeTab === 'reposts' && (() => {
        const repostList = posts.filter((p) => p.isRepostedByMe)
        return repostList.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandLight, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
              <Repeat size={24} color={colors.brand} />
            </View>
            <Text style={styles.emptyTitle}>No Reposts Yet</Text>
            <Text style={styles.emptyText}>Voices and posts you repost will appear on your profile tab.</Text>
          </View>
        ) : (
          <View style={styles.postsList}>
            {repostList.map((item) => (
              <MobilePostCard
                key={item.id}
                post={item}
                currentUserId={user?.id}
                onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                onPressAuthor={(authorId) => setSelectedProfileTarget({ userId: authorId })}
                onPressMention={(username) => setSelectedProfileTarget({ username })}
              />
            ))}
          </View>
        )
      })()}

      {activeTab === 'tagged' && (() => {
        const taggedPosts = posts.filter(
          (p) => profile?.username && p.content?.toLowerCase().includes(`@${profile.username.toLowerCase()}`)
        )
        return taggedPosts.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandLight, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
              <UserCheck size={24} color={colors.brand} />
            </View>
            <Text style={styles.emptyTitle}>No Tagged Voices</Text>
            <Text style={styles.emptyText}>When someone tags you in a voice or whisper, it will show up here.</Text>
          </View>
        ) : (
          <View style={styles.postsList}>
            {taggedPosts.map((item) => (
              <MobilePostCard
                key={item.id}
                post={item}
                currentUserId={user?.id}
                onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                onPressAuthor={(authorId) => setSelectedProfileTarget({ userId: authorId })}
                onPressMention={(username) => setSelectedProfileTarget({ username })}
              />
            ))}
          </View>
        )
      })()}

      {activeTab === 'saved' && (
        savedPosts.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#fef3c7', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
              <Bookmark size={24} color="#d97706" fill="#d97706" />
            </View>
            <Text style={styles.emptyTitle}>No Saved Voices</Text>
            <Text style={styles.emptyText}>Voices, whispers, and thoughts you bookmark will stay safe in this tab.</Text>
          </View>
        ) : (
          <View style={styles.postsList}>
            {savedPosts.map((item) => (
              <MobilePostCard
                key={item.id}
                post={item}
                currentUserId={user?.id}
                onDelete={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                onPressAuthor={(authorId) => setSelectedProfileTarget({ userId: authorId })}
                onPressMention={(username) => setSelectedProfileTarget({ username })}
                onToggleSave={(id, isSaved) => {
                  if (!isSaved) {
                    setSavedPosts((prev) => prev.filter((p) => p.id !== id))
                  }
                }}
              />
            ))}
          </View>
        )
      )}

      {/* Edit Profile Modal */}
      {profile && (
        <EditProfileModal
          visible={editModalVisible}
          initialProfile={{
            displayName: profile.display_name,
            bio: profile.bio,
            isPrivate: profile.is_private,
            avatarUrl: profile.avatar_url,
          }}
          onClose={() => setEditModalVisible(false)}
          onUpdated={() => user && fetchProfileData(user.id)}
        />
      )}

      {/* Follow List Modal (Followers & Following) */}
      {user && profile && (
        <FollowListModal
          visible={followModalVisible}
          onClose={() => setFollowModalVisible(false)}
          targetUserId={user.id}
          targetUsername={profile.username}
          initialTab={followModalTab}
          canView={true}
          currentUserId={user.id}
        />
      )}

      {/* Public Profile Modal (when tapping mentions/authors) */}
      {selectedProfileTarget && (
        <PublicProfileModal
          visible={!!selectedProfileTarget}
          userId={selectedProfileTarget.userId}
          username={selectedProfileTarget.username}
          currentUserId={user?.id}
          onClose={() => setSelectedProfileTarget(null)}
        />
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.gray50 },
  scrollContent: { alignItems: 'center', paddingTop: 16, paddingHorizontal: 24, paddingBottom: 100 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topHeaderBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    paddingHorizontal: 4,
  },
  headerTitle: { fontSize: 20, fontWeight: '700', color: colors.gray900 },
  settingsBtn: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.04)',
  },
  avatarWrapper: {
    position: 'relative',
    marginBottom: 16,
  },
  avatarCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.brandLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  avatarImg: {
    width: 88,
    height: 88,
  },
  avatarLetter: { fontSize: 36, fontWeight: '700', color: colors.brand },
  nameGroup: { alignItems: 'center', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  displayName: { fontSize: 22, fontWeight: '700', color: colors.gray900 },
  username: { fontSize: 14, color: colors.gray500, marginTop: 2 },
  bio: {
    fontSize: 14,
    color: colors.gray600,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 20,
    marginBottom: 16,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 32,
    marginVertical: 16,
    paddingVertical: 16,
    paddingHorizontal: 24,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.gray200,
    width: '100%',
    justifyContent: 'space-around',
  },
  stat: { alignItems: 'center' },
  statNumber: { fontSize: 18, fontWeight: '700', color: colors.gray900 },
  statLabel: { fontSize: 12, color: colors.gray500, marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 12, width: '100%', marginTop: 8 },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.gray300,
    borderRadius: 12,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
  },
  editBtnText: { fontSize: 14, fontWeight: '600', color: colors.gray800 },
  signOutBtn: {
    width: 48,
    height: 48,
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fef2f2',
  },
  whisperLinkCard: {
    width: '100%',
    marginTop: 16,
    padding: 16,
    backgroundColor: colors.brand,
    borderRadius: 16,
    gap: 8,
  },
  whisperLinkHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  whisperIcon: { fontSize: 18 },
  whisperTitle: { fontSize: 14, fontWeight: '700', color: '#ffffff' },
  whisperSubtitle: { fontSize: 12, color: 'rgba(255,255,255,0.8)', lineHeight: 16 },
  whisperUrlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 10,
    padding: 8,
    marginTop: 4,
  },
  whisperUrlText: { flex: 1, fontSize: 12, color: '#ffffff', fontFamily: 'monospace', marginRight: 8 },
  shareBtn: { backgroundColor: '#ffffff', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 12 },
  shareBtnText: { fontSize: 12, fontWeight: '700', color: colors.brand },
  tabBar: {
    width: '100%',
    flexDirection: 'row',
    marginTop: 20,
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray200,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    position: 'relative',
  },
  tabButtonActive: {},
  activeIndicator: {
    position: 'absolute',
    bottom: -1,
    left: '20%',
    right: '20%',
    height: 2.5,
    backgroundColor: colors.brand,
    borderRadius: 2,
  },
  postsSectionHeader: { width: '100%', marginTop: 24, marginBottom: 12 },
  postsSectionTitle: { fontSize: 16, fontWeight: '700', color: colors.gray900 },
  postsList: { width: '100%', gap: 12 },
  emptyCard: {
    width: '100%',
    padding: 32,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.gray200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.gray900,
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 13,
    color: colors.gray500,
    textAlign: 'center',
    lineHeight: 18,
  },
})
