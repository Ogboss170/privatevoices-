import React, { useRef, useState, useEffect } from 'react'
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Dimensions,
  TextInput,
  Share,
  Alert,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Animated,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av'
import { Image } from 'expo-image'
import {
  ArrowLeft,
  MoreVertical,
  MessageCircle,
  Repeat,
  Sparkles,
  Bookmark,
  Share2,
  BarChart2,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Send,
  X,
  Languages,
} from 'lucide-react-native'
import type { Post } from '@private-voices/shared'
import { needsTranslation } from '@private-voices/shared'
import { supabase } from '../lib/supabase'
import { useTheme } from '../context/ThemeContext'

interface MobileReelsModalProps {
  visible: boolean
  posts: Post[]
  initialPostId: string
  currentUserId?: string | null
  onClose: () => void
  onPostUpdate?: (postId: string, patch: Partial<Post>) => void
}

const SPEEDS = [1, 1.25, 1.5, 2] as const

function formatRemaining(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '-0:00'
  const totalSec = Math.floor(ms / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `-${mins}:${secs.toString().padStart(2, '0')}`
}

export function MobileReelsModal({
  visible,
  posts,
  initialPostId,
  currentUserId,
  onClose,
  onPostUpdate,
}: MobileReelsModalProps) {
  const { height: windowHeight } = Dimensions.get('window')
  const [containerHeight, setContainerHeight] = useState(windowHeight)
  const initialIndex = Math.max(
    0,
    posts.findIndex((p) => p.id === initialPostId)
  )
  const [activeIndex, setActiveIndex] = useState(initialIndex)
  const [muted, setMuted] = useState(false)
  const [speedIdx, setSpeedIdx] = useState(0)

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 65 }).current
  const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
    if (viewableItems?.length > 0 && typeof viewableItems[0].index === 'number') {
      setActiveIndex(viewableItems[0].index)
    }
  }).current

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={styles.root}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height
          if (h > 0 && Math.abs(h - containerHeight) > 2) {
            setContainerHeight(h)
          }
        }}
      >
        <FlatList
          data={posts}
          keyExtractor={(item) => item.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          snapToInterval={containerHeight}
          snapToAlignment="start"
          disableIntervalMomentum
          decelerationRate="fast"
          initialScrollIndex={initialIndex}
          getItemLayout={(_, index) => ({
            length: containerHeight,
            offset: containerHeight * index,
            index,
          })}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          renderItem={({ item, index }) => (
            <ReelSlide
              post={item}
              height={containerHeight}
              isActive={index === activeIndex}
              currentUserId={currentUserId}
              muted={muted}
              speed={SPEEDS[speedIdx]}
              onToggleMute={() => setMuted((m) => !m)}
              onCycleSpeed={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
              onClose={onClose}
              onPostUpdate={onPostUpdate}
            />
          )}
        />
      </View>
    </Modal>
  )
}

function ReelSlide({
  post,
  height,
  isActive,
  currentUserId,
  muted,
  speed,
  onToggleMute,
  onCycleSpeed,
  onClose,
  onPostUpdate,
}: {
  post: Post
  height: number
  isActive: boolean
  currentUserId?: string | null
  muted: boolean
  speed: number
  onToggleMute: () => void
  onCycleSpeed: () => void
  onClose: () => void
  onPostUpdate?: (postId: string, patch: Partial<Post>) => void
}) {
  const insets = useSafeAreaInsets()
  const videoRef = useRef<Video>(null)
  const [paused, setPaused] = useState(false)
  const [fillMode, setFillMode] = useState(true)
  const [positionMs, setPositionMs] = useState(0)
  const [durationMs, setDurationMs] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [barWidth, setBarWidth] = useState(1)
  const [showOverlay, setShowOverlay] = useState(true)
  const overlayOpacity = useRef(new Animated.Value(1)).current

  const toggleOverlay = (next?: boolean) => {
    const target = typeof next === 'boolean' ? next : !showOverlay
    setShowOverlay(target)
    Animated.timing(overlayOpacity, {
      toValue: target ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start()
  }
  const { language } = useTheme()
  const [translatedCaption, setTranslatedCaption] = useState<string | null>(null)
  const [showTranslated, setShowTranslated] = useState(false)
  const [translating, setTranslating] = useState(false)

  const [liked, setLiked] = useState(post.isLikedByMe)
  const [likeCount, setLikeCount] = useState(post.likeCount || 0)
  const [reposted, setReposted] = useState(post.isRepostedByMe)
  const [repostCount, setRepostCount] = useState(post.repostCount)
  const [saved, setSaved] = useState(post.isSavedByMe)
  const [commentCount, setCommentCount] = useState(post.commentCount)
  const [following, setFollowing] = useState(false)

  const [showComments, setShowComments] = useState(false)
  const [comments, setComments] = useState<any[]>([])
  const [loadingComments, setLoadingComments] = useState(false)
  const [newComment, setNewComment] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const isOwner = !!currentUserId && currentUserId === post.authorId
  const displayName = post.isMasked
    ? post.maskedPersona || 'Masked Voice'
    : post.author?.displayName || post.author?.username || 'Member'
  const authorName = post.isMasked
    ? post.maskedPersona || 'Masked Voice'
    : `@${post.author?.username || 'user'}`

  useEffect(() => {
    if (!currentUserId || isOwner || post.isMasked || !post.authorId) return
    supabase
      .from('follows')
      .select('id')
      .eq('follower_id', currentUserId)
      .eq('following_id', post.authorId)
      .maybeSingle()
      .then(({ data }) => setFollowing(!!data))
  }, [currentUserId, isOwner, post.isMasked, post.authorId])

  useEffect(() => {
    if (!isActive) setPaused(false)
  }, [isActive])

  const onPlaybackStatusUpdate = (status: AVPlaybackStatus) => {
    if (!status.isLoaded) return
    setPositionMs(status.positionMillis || 0)
    setDurationMs(status.durationMillis || 0)
  }

  const handleSeek = async (locationX: number) => {
    if (!durationMs || barWidth <= 0) return
    const ratio = Math.max(0, Math.min(1, locationX / barWidth))
    await videoRef.current?.setPositionAsync(ratio * durationMs).catch(() => {})
  }

  const toggleFollow = async () => {
    if (!currentUserId || isOwner || post.isMasked) return
    const next = !following
    setFollowing(next)
    if (next) {
      await supabase.from('follows').insert({ follower_id: currentUserId, following_id: post.authorId })
    } else {
      await supabase
        .from('follows')
        .delete()
        .eq('follower_id', currentUserId)
        .eq('following_id', post.authorId)
    }
  }

  const toggleResonate = async () => {
    if (!currentUserId) return
    const next = !liked
    const nextCount = Math.max(0, likeCount + (next ? 1 : -1))
    setLiked(next)
    setLikeCount(nextCount)
    onPostUpdate?.(post.id, {
      isLikedByMe: next,
      likeCount: nextCount,
    })
    if (next) await supabase.from('likes').insert({ post_id: post.id, user_id: currentUserId })
    else await supabase.from('likes').delete().eq('post_id', post.id).eq('user_id', currentUserId)
  }

  const toggleRepost = async () => {
    if (!currentUserId) return
    const next = !reposted
    setReposted(next)
    const nextCount = Math.max(0, repostCount + (next ? 1 : -1))
    setRepostCount(nextCount)
    onPostUpdate?.(post.id, { isRepostedByMe: next, repostCount: nextCount })
    if (next) await supabase.from('reposts').insert({ post_id: post.id, user_id: currentUserId })
    else await supabase.from('reposts').delete().eq('post_id', post.id).eq('user_id', currentUserId)
  }

  const toggleSave = async () => {
    if (!currentUserId) return
    const next = !saved
    setSaved(next)
    onPostUpdate?.(post.id, { isSavedByMe: next })
    if (next) await supabase.from('saved_posts').insert({ post_id: post.id, user_id: currentUserId })
    else await supabase.from('saved_posts').delete().eq('post_id', post.id).eq('user_id', currentUserId)
  }

  const handleShare = async () => {
    await Share.share({ message: `${post.content}\n\n— via Private Voices` }).catch(() => {})
  }

  const openMenu = () => {
    Alert.alert('Video Options', undefined, [
      { text: saved ? 'Unsave' : 'Save', onPress: toggleSave },
      { text: 'Share', onPress: handleShare },
      { text: 'Cancel', style: 'cancel' },
    ])
  }

  const openComments = async () => {
    setShowComments(true)
    if (comments.length > 0) return
    setLoadingComments(true)
    const { data } = await supabase
      .from('comments')
      .select('id, content, created_at, author:profiles!comments_user_id_fkey(username, display_name, avatar_url)')
      .eq('post_id', post.id)
      .order('created_at', { ascending: false })
      .limit(30)
    setComments(data || [])
    setLoadingComments(false)
  }

  const submitComment = async () => {
    if (!currentUserId || !newComment.trim() || submitting) return
    setSubmitting(true)
    const content = newComment.trim()
    setNewComment('')
    const { data } = await supabase
      .from('comments')
      .insert({ post_id: post.id, user_id: currentUserId, content })
      .select('id, content, created_at, author:profiles!comments_user_id_fkey(username, display_name, avatar_url)')
      .single()
    if (data) {
      setComments((prev) => [data, ...prev])
      const nextCount = commentCount + 1
      setCommentCount(nextCount)
      onPostUpdate?.(post.id, { commentCount: nextCount })
    }
    setSubmitting(false)
  }

  const progressPct = durationMs > 0 ? Math.min(100, (positionMs / durationMs) * 100) : 0

  return (
    <View style={[styles.slide, { height }]}>
      {/* Video (tap toggles overlay without pausing) */}
      <Pressable style={styles.videoWrap} onPress={() => toggleOverlay()}>
        <Video
          ref={videoRef}
          source={{ uri: post.videoUrl || '' }}
          style={styles.video}
          resizeMode={fillMode ? ResizeMode.COVER : ResizeMode.CONTAIN}
          shouldPlay={isActive && !paused}
          isLooping
          isMuted={muted}
          rate={speed}
          onPlaybackStatusUpdate={onPlaybackStatusUpdate}
        />
        {paused && showOverlay && (
          <TouchableOpacity style={styles.playOverlay} onPress={() => setPaused(false)} activeOpacity={0.9}>
            <View style={styles.playCircle}>
              <Play size={28} color="#fff" fill="#fff" />
            </View>
          </TouchableOpacity>
        )}
      </Pressable>

      {/* Top Navigation (tapping top area hides overlay) */}
      <Animated.View
        pointerEvents={showOverlay ? 'box-none' : 'none'}
        style={[styles.topBar, { paddingTop: insets.top + 8, opacity: overlayOpacity }]}
      >
        <TouchableOpacity style={styles.topBtn} onPress={onClose} accessibilityLabel="Back">
          <ArrowLeft size={22} color="#fff" />
        </TouchableOpacity>
        <Pressable style={{ flex: 1, height: 40 }} onPress={() => toggleOverlay(false)} />
        <TouchableOpacity style={styles.topBtn} onPress={openMenu} accessibilityLabel="More options">
          <MoreVertical size={20} color="#fff" />
        </TouchableOpacity>
      </Animated.View>

      {/* Right Vertical Engagement Column */}
      <Animated.View
        pointerEvents={showOverlay ? 'auto' : 'none'}
        style={[styles.rightColumn, { bottom: Math.max(insets.bottom, 12) + 86, opacity: overlayOpacity }]}
      >
        <TouchableOpacity style={styles.rightColItem} onPress={openComments}>
          <MessageCircle size={23} color="#fff" />
          <Text style={styles.actionText}>{commentCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.rightColItem} onPress={toggleRepost}>
          <Repeat size={23} color={reposted ? '#34d399' : '#fff'} />
          <Text style={[styles.actionText, reposted && { color: '#34d399' }]}>{repostCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.rightColItem} onPress={toggleResonate}>
          <Sparkles size={23} color={liked ? '#fcd34d' : '#fff'} fill={liked ? '#fcd34d' : 'none'} />
          <Text style={[styles.actionText, liked && { color: '#fcd34d' }]}>
            {likeCount > 0 ? likeCount : 'Resonate'}
          </Text>
        </TouchableOpacity>

        {isOwner && (
          <View style={styles.rightColItem}>
            <BarChart2 size={21} color="#c4b5fd" />
            <Text style={[styles.actionText, { color: '#c4b5fd' }]}>{post.viewCount || 0}</Text>
          </View>
        )}

        <TouchableOpacity style={styles.rightColItem} onPress={toggleSave}>
          <Bookmark size={22} color={saved ? '#a78bfa' : '#fff'} fill={saved ? '#a78bfa' : 'none'} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.rightColItem} onPress={handleShare}>
          <Share2 size={22} color="#fff" />
        </TouchableOpacity>
      </Animated.View>

      {/* Bottom Overlay */}
      <Animated.View
        pointerEvents={showOverlay ? 'auto' : 'none'}
        style={[styles.bottomOverlay, { paddingBottom: Math.max(insets.bottom, 12), opacity: overlayOpacity }]}
      >
        <View style={{ paddingRight: 56, gap: 8 }}>
          {/* Creator + Follow */}
          <View style={styles.creatorRow}>
            <View style={styles.creatorLeft}>
              {post.isMasked || !post.author?.avatarUrl ? (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarLetter}>
                    {post.isMasked ? '🎭' : (post.author?.username || 'U').charAt(0).toUpperCase()}
                  </Text>
                </View>
              ) : (
                <Image source={{ uri: post.author.avatarUrl }} style={styles.avatarImg} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.username} numberOfLines={1}>
                  {displayName}
                </Text>
                {!post.isMasked && (
                  <Text style={styles.handle} numberOfLines={1}>
                    {authorName}
                  </Text>
                )}
              </View>
            </View>
            {!isOwner && !post.isMasked && (
              <TouchableOpacity
                style={[styles.followBtn, following && styles.followingBtn]}
                onPress={toggleFollow}
              >
                <Text style={[styles.followText, following && { color: '#fff' }]}>
                  {following ? 'Following' : 'Follow'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Caption */}
          {!!post.content && (
            <View style={{ gap: 4 }}>
              <TouchableOpacity onPress={() => setExpanded((e) => !e)} activeOpacity={0.9}>
                <Text style={styles.caption} numberOfLines={expanded ? undefined : 2}>
                  {showTranslated && translatedCaption ? translatedCaption : post.content}
                </Text>
              </TouchableOpacity>
              {(showTranslated || needsTranslation(post.content, language)) && (
                <TouchableOpacity
                  onPress={async () => {
                    if (translatedCaption) {
                      setShowTranslated((v) => !v)
                      return
                    }
                    setTranslating(true)
                    try {
                      const apiUrl = process.env.EXPO_PUBLIC_API_URL || 'https://private-voices-web.vercel.app'
                      const res = await fetch(`${apiUrl}/api/translate`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ text: post.content, targetLanguage: language }),
                      })
                      const data = await res.json()
                      if (data.translatedText) {
                        setTranslatedCaption(data.translatedText)
                        setShowTranslated(true)
                      }
                    } catch {
                      // ignore
                    } finally {
                      setTranslating(false)
                    }
                  }}
                  disabled={translating}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <Languages size={11} color="#38bdf8" />
                  <Text style={{ fontSize: 11, fontWeight: '600', color: '#38bdf8' }}>
                    {translating ? 'Translating...' : showTranslated ? 'Show original' : 'Translate'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* Progress Bar */}
        <Pressable
          style={styles.progressTouch}
          onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
          onPress={(e) => handleSeek(e.nativeEvent.locationX)}
        >
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
          </View>
        </Pressable>

        {/* Playback Controls */}
        <View style={styles.controlsRow}>
          <View style={styles.controlsGroup}>
            <TouchableOpacity onPress={() => setPaused((p) => !p)} hitSlop={8}>
              {paused ? <Play size={16} color="#fff" fill="#fff" /> : <Pause size={16} color="#fff" fill="#fff" />}
            </TouchableOpacity>
            <Text style={styles.remainingText}>{formatRemaining(Math.max(0, durationMs - positionMs))}</Text>
          </View>

          <View style={styles.controlsGroup}>
            <TouchableOpacity style={styles.speedPill} onPress={onCycleSpeed}>
              <Text style={styles.speedText}>{speed}x</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onToggleMute} hitSlop={8}>
              {muted ? <VolumeX size={17} color="#fff" /> : <Volume2 size={17} color="#fff" />}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setFillMode((f) => !f)} hitSlop={8}>
              <Maximize2 size={16} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>

      {/* Half-sheet Replies Modal */}
      <Modal visible={showComments} transparent animationType="slide" onRequestClose={() => setShowComments(false)}>
        <KeyboardAvoidingView
          style={styles.commentsOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={{ flex: 1 }} onPress={() => setShowComments(false)} />
          <SafeAreaView style={styles.commentsSheet} edges={['bottom']}>
            <View style={styles.commentsHeader}>
              <Text style={styles.commentsTitle}>Comments ({commentCount})</Text>
              <TouchableOpacity onPress={() => setShowComments(false)} hitSlop={10}>
                <X size={20} color="#a1a1aa" />
              </TouchableOpacity>
            </View>
            <FlatList
              data={comments}
              keyExtractor={(c) => c.id}
              style={{ flex: 1 }}
              ListEmptyComponent={
                <Text style={styles.commentsEmpty}>
                  {loadingComments ? 'Loading comments...' : 'No comments yet.'}
                </Text>
              }
              renderItem={({ item }) => (
                <View style={styles.commentRow}>
                  <View style={styles.commentAvatar}>
                    <Text style={styles.commentAvatarText}>
                      {(item.author?.username || 'U').charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.commentUser}>@{item.author?.username || 'user'}</Text>
                    <Text style={styles.commentText}>{item.content}</Text>
                  </View>
                </View>
              )}
            />
            {currentUserId && (
              <View style={styles.commentInputRow}>
                <TextInput
                  style={styles.commentInput}
                  value={newComment}
                  onChangeText={setNewComment}
                  placeholder="Write a reply..."
                  placeholderTextColor="#71717a"
                />
                <TouchableOpacity
                  style={[styles.commentSend, (!newComment.trim() || submitting) && { opacity: 0.4 }]}
                  disabled={!newComment.trim() || submitting}
                  onPress={submitComment}
                >
                  <Send size={15} color="#fff" />
                </TouchableOpacity>
              </View>
            )}
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  slide: { width: '100%', backgroundColor: '#000', position: 'relative' },
  videoWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  video: { width: '100%', height: '100%' },
  playOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center' },
  playCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  topBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  bottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 28,
    backgroundColor: 'rgba(0,0,0,0.68)',
    gap: 10,
  },
  creatorRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  creatorLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, marginRight: 10 },
  avatarImg: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  avatarFallback: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(124,58,237,0.4)', alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { color: '#fff', fontWeight: '700', fontSize: 15 },
  username: { color: '#fff', fontWeight: '700', fontSize: 14 },
  handle: { color: 'rgba(255,255,255,0.6)', fontSize: 12 },
  followBtn: { backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 18 },
  followingBtn: { backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  followText: { color: '#000', fontSize: 12, fontWeight: '700' },
  caption: { color: 'rgba(255,255,255,0.92)', fontSize: 14, lineHeight: 19 },
  actionsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 },
  rightColumn: { position: 'absolute', right: 12, zIndex: 25, alignItems: 'center', gap: 16 },
  rightColItem: { alignItems: 'center', gap: 3 },
  actionItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  resonateActive: { backgroundColor: 'rgba(245,158,11,0.18)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 14 },
  progressTouch: { paddingVertical: 6 },
  progressTrack: { height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#ffffff' },
  controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  controlsGroup: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  remainingText: { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
  speedPill: { backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  speedText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  commentsOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  commentsSheet: { height: '55%', backgroundColor: '#100c22', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 14 },
  commentsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)' },
  commentsTitle: { color: '#fff', fontWeight: '700', fontSize: 15 },
  commentsEmpty: { color: '#a1a1aa', textAlign: 'center', marginTop: 28, fontSize: 13 },
  commentRow: { flexDirection: 'row', gap: 10, paddingVertical: 10 },
  commentAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(124,58,237,0.35)', alignItems: 'center', justifyContent: 'center' },
  commentAvatarText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  commentUser: { color: '#fff', fontWeight: '700', fontSize: 12 },
  commentText: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 2 },
  commentInputRow: { flexDirection: 'row', gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)' },
  commentInput: { flex: 1, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, color: '#fff', fontSize: 13 },
  commentSend: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#7c3aed', alignItems: 'center', justifyContent: 'center' },
})
