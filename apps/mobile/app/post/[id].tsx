import React, { useState, useEffect, useCallback } from 'react'
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  Share,
  KeyboardAvoidingView,
  Platform,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ArrowLeft, Send, Heart, Repeat, Bookmark, Share2, MessageCircle, Trash2 } from 'lucide-react-native'
import { Image } from 'expo-image'
import { supabase } from '../../lib/supabase'
import { colors } from '../../constants/colors'
import { MobilePostCard } from '../../components/MobilePostCard'
import { PublicProfileModal } from '../../components/PublicProfileModal'
import { FormattedText } from '../../components/FormattedText'
import { MentionSuggestions } from '../../components/MentionSuggestions'
import type { Post } from '@private-voices/shared'
import { extractPostMediaAndCleanContent } from '@private-voices/shared'

export default function PostDetailScreen() {
  const params = useLocalSearchParams()
  const postId = params.id as string
  const router = useRouter()

  const [post, setPost] = useState<Post | null>(null)
  const [comments, setComments] = useState<any[]>([])
  const [commentSort, setCommentSort] = useState<'newest' | 'top'>('newest')
  const [loading, setLoading] = useState(true)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [commentText, setCommentText] = useState('')
  const [submittingComment, setSubmittingComment] = useState(false)
  const [replyToComment, setReplyToComment] = useState<{ id: string; username: string } | null>(null)
  const [selectedProfileTarget, setSelectedProfileTarget] = useState<{ userId?: string; username?: string } | null>(null)

  async function handleDeleteComment(commentId: string) {
    Alert.alert(
      'Delete Comment',
      'Are you sure you want to delete this comment?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const prevComments = [...comments]
            setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_id !== commentId))
            setPost((prev) => (prev ? { ...prev, commentCount: Math.max(0, prev.commentCount - 1) } : null))

            try {
              const { error } = await supabase.from('comments').delete().eq('id', commentId)
              if (error) {
                setComments(prevComments)
                setPost((prev) => (prev ? { ...prev, commentCount: prev.commentCount + 1 } : null))
                Alert.alert('Error', error.message)
              }
            } catch (err: any) {
              setComments(prevComments)
              setPost((prev) => (prev ? { ...prev, commentCount: prev.commentCount + 1 } : null))
              Alert.alert('Error', err.message)
            }
          },
        },
      ]
    )
  }

  const mentionMatch = commentText.match(/(?:^|\s)@([a-zA-Z0-9_]*)$/)
  const mentionQuery = mentionMatch ? mentionMatch[1] : null
  const isMentioning = mentionQuery !== null

  function handleSelectMention(username: string) {
    setCommentText((prev) => {
      return prev.replace(/(?:^|\s)@([a-zA-Z0-9_]*)$/, (match) => {
        const prefix = match.startsWith(' ') ? ' ' : ''
        return `${prefix}@${username} `
      })
    })
  }

  const fetchPostDetail = useCallback(async () => {
    setLoading(true)
    const { data: userRes } = await supabase.auth.getUser()
    const uId = userRes?.user?.id || null
    setCurrentUserId(uId)

    // 1. Fetch Post
    let { data: p, error: pErr } = await supabase
      .from('posts')
      .select('*, author:profiles!posts_author_id_fkey(id, username, display_name, avatar_url), community:communities!posts_community_id_fkey(id, name, slug)')
      .eq('id', postId)
      .maybeSingle()

    if (pErr || !p) {
      const fallback = await supabase.from('posts').select('*').eq('id', postId).maybeSingle()
      p = fallback.data
    }

    if (!p) {
      setLoading(false)
      return
    }

    // Author metadata
    let authorObj = p.author
    if (!authorObj) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .eq('id', p.author_id)
        .maybeSingle()
      authorObj = prof
    }

    // Likes / Saved / Repost / Counts
    let likeCount = 0, commentCount = 0, repostCount = 0, viewCount = 0
    let isLiked = false, isSaved = false, isReposted = false

    try {
      const [{ count: lc }, { count: cc }, { count: rc }, { count: vc }] = await Promise.all([
        supabase.from('likes').select('*', { count: 'exact', head: true }).eq('post_id', p.id),
        supabase.from('comments').select('*', { count: 'exact', head: true }).eq('post_id', p.id),
        supabase.from('reposts').select('*', { count: 'exact', head: true }).eq('post_id', p.id),
        supabase.from('post_views').select('*', { count: 'exact', head: true }).eq('post_id', p.id),
      ])
      likeCount = lc ?? 0
      commentCount = cc ?? 0
      repostCount = rc ?? 0
      viewCount = vc ?? 0

      if (uId) {
        const [{ data: myLike }, { data: mySave }, { data: myRepost }] = await Promise.all([
          supabase.from('likes').select('user_id').match({ user_id: uId, post_id: p.id }).maybeSingle(),
          supabase.from('saved_posts').select('user_id').match({ user_id: uId, post_id: p.id }).maybeSingle(),
          supabase.from('reposts').select('user_id').match({ user_id: uId, post_id: p.id }).maybeSingle(),
        ])
        isLiked = !!myLike
        isSaved = !!mySave
        isReposted = !!myRepost
      }
    } catch {
      // ignore
    }

    const { content: cleanContent, imageUrls } = extractPostMediaAndCleanContent(p.content, p.image_urls)

    setPost({
      id: p.id,
      authorId: p.author_id,
      author: {
        id: authorObj?.id || p.author_id,
        username: authorObj?.username || 'user',
        displayName: authorObj?.display_name || 'User',
        avatarUrl: authorObj?.avatar_url || null,
      },
      community: p.community ? { id: p.community.id, name: p.community.name, slug: p.community.slug } : undefined,
      content: cleanContent,
      imageUrls,
      hashtags: [],
      likeCount,
      commentCount,
      repostCount,
      viewCount,
      isLikedByMe: isLiked,
      isSavedByMe: isSaved,
      isRepostedByMe: isReposted,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    })

    // 2. Fetch Comments Thread
    let { data: comms } = await supabase
      .from('comments')
      .select('*, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url)')
      .eq('post_id', postId)
      .order('created_at', { ascending: true })

    if (!comms) {
      const fbComms = await supabase.from('comments').select('*').eq('post_id', postId).order('created_at', { ascending: true })
      comms = fbComms.data
    }

    const commentList = comms ?? []
    if (commentList.length > 0) {
      const commentIds = commentList.map((c: any) => c.id)
      const [likesRes, myLikesRes] = await Promise.all([
        supabase.from('comment_likes').select('comment_id').in('comment_id', commentIds),
        uId
          ? supabase.from('comment_likes').select('comment_id').eq('user_id', uId).in('comment_id', commentIds)
          : Promise.resolve({ data: [] }),
      ])

      const likeCountsMap = new Map<string, number>()
      ;(likesRes.data || []).forEach((row: any) => {
        likeCountsMap.set(row.comment_id, (likeCountsMap.get(row.comment_id) || 0) + 1)
      })

      const myLikedSet = new Set((myLikesRes.data || []).map((row: any) => row.comment_id))

      setComments(
        commentList.map((c: any) => ({
          ...c,
          likeCount: likeCountsMap.get(c.id) || 0,
          isLikedByMe: myLikedSet.has(c.id),
        }))
      )
    } else {
      setComments([])
    }
    setLoading(false)
  }, [postId])

  useEffect(() => {
    fetchPostDetail()
  }, [fetchPostDetail])

  // Real-Time Comments & Reaction Updates
  useEffect(() => {
    if (!postId) return

    const channel = supabase
      .channel(`post-detail-realtime:${postId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'comments',
          filter: `post_id=eq.${postId}`,
        },
        async (payload) => {
          const newComm = payload.new as any
          let authorData = null
          if (newComm.author_id) {
            const { data } = await supabase
              .from('profiles')
              .select('id, username, display_name, avatar_url')
              .eq('id', newComm.author_id)
              .maybeSingle()
            authorData = data
          }

          setComments((prev) => {
            if (prev.some((c) => c.id === newComm.id)) return prev
            return [
              ...prev,
              {
                ...newComm,
                author: authorData || { id: newComm.author_id, username: 'anonymous', display_name: 'Anonymous' },
                likeCount: 0,
                isLikedByMe: false,
              },
            ]
          })
          setPost((prev) => (prev ? { ...prev, commentCount: (prev.commentCount || 0) + 1 } : null))
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'comments',
          filter: `post_id=eq.${postId}`,
        },
        (payload) => {
          setComments((prev) => prev.filter((c) => c.id !== payload.old.id && c.parent_id !== payload.old.id))
          setPost((prev) => (prev ? { ...prev, commentCount: Math.max(0, (prev.commentCount || 0) - 1) } : null))
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'likes',
          filter: `post_id=eq.${postId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            if ((payload.new as any)?.user_id !== currentUserId) {
              setPost((prev) => (prev ? { ...prev, likeCount: (prev.likeCount || 0) + 1 } : null))
            }
          } else if (payload.eventType === 'DELETE') {
            if ((payload.old as any)?.user_id !== currentUserId) {
              setPost((prev) => (prev ? { ...prev, likeCount: Math.max(0, (prev.likeCount || 0) - 1) } : null))
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'comment_likes',
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const row = payload.new as any
            if (row.user_id !== currentUserId) {
              setComments((prev) =>
                prev.map((c) => (c.id === row.comment_id ? { ...c, likeCount: (c.likeCount || 0) + 1 } : c))
              )
            }
          } else if (payload.eventType === 'DELETE') {
            const row = payload.old as any
            if (row.user_id !== currentUserId) {
              setComments((prev) =>
                prev.map((c) => (c.id === row.comment_id ? { ...c, likeCount: Math.max(0, (c.likeCount || 0) - 1) } : c))
              )
            }
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [postId, currentUserId])

  async function handleAddComment() {
    if (!commentText.trim() || !post) return
    if (!currentUserId) {
      Alert.alert('Login Required', 'Please log in to leave a comment.')
      return
    }

    setSubmittingComment(true)
    const { data: newComment, error } = await supabase
      .from('comments')
      .insert({
        post_id: post.id,
        author_id: currentUserId,
        content: commentText.trim(),
        parent_id: replyToComment?.id || null,
      })
      .select('*, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url)')
      .maybeSingle()

    if (error) {
      Alert.alert('Error', error.message)
    } else if (newComment) {
      setComments((prev) => [...prev, { ...newComment, likeCount: 0, isLikedByMe: false }])
      setCommentText('')
      setReplyToComment(null)
      setPost((prev) => (prev ? { ...prev, commentCount: prev.commentCount + 1 } : null))
    }
    setSubmittingComment(false)
  }

  async function handleToggleLikeComment(commentId: string) {
    if (!currentUserId) {
      Alert.alert('Login Required', 'Please log in to like comments.')
      return
    }

    const currentComment = comments.find((c) => c.id === commentId)
    if (!currentComment) return

    const wasLiked = !!currentComment.isLikedByMe
    const newLiked = !wasLiked
    const newCount = Math.max(0, (currentComment.likeCount || 0) + (newLiked ? 1 : -1))

    // Optimistic UI update
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? { ...c, isLikedByMe: newLiked, likeCount: newCount }
          : c
      )
    )

    try {
      if (newLiked) {
        await supabase.from('comment_likes').insert({
          user_id: currentUserId,
          comment_id: commentId,
        })
      } else {
        await supabase
          .from('comment_likes')
          .delete()
          .match({ user_id: currentUserId, comment_id: commentId })
      }
    } catch {
      // Revert optimistic update
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? { ...c, isLikedByMe: wasLiked, likeCount: currentComment.likeCount || 0 }
            : c
        )
      )
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      </SafeAreaView>
    )
  }

  if (!post) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.emptyTitle}>Voice Not Found</Text>
          <TouchableOpacity style={styles.backBtnAction} onPress={() => router.back()}>
            <Text style={styles.backBtnText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        {/* Top Header */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
            <ArrowLeft size={20} color={colors.gray800} />
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>Voice Thread</Text>
        </View>

        <ScrollView
          style={styles.scrollContainer}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {/* Main Full Post Card */}
          <MobilePostCard
            post={post}
            currentUserId={currentUserId || undefined}
            onDelete={() => router.back()}
            onPressAuthor={(authorId) => setSelectedProfileTarget({ userId: authorId })}
            onPressMention={(username) => setSelectedProfileTarget({ username })}
          />

          {/* Comments Section */}
          <View style={styles.commentsSection}>
            <View style={styles.commentSortRow}>
              <Text style={styles.commentsSectionTitle}>
                Comments ({comments.length})
              </Text>
              <View style={styles.commentSortTabs}>
                <TouchableOpacity
                  onPress={() => setCommentSort('newest')}
                  style={[styles.commentSortTab, commentSort === 'newest' && styles.commentSortTabActive]}
                >
                  <Text style={[styles.commentSortTabText, commentSort === 'newest' && styles.commentSortTabTextActive]}>
                    Newest
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setCommentSort('top')}
                  style={[styles.commentSortTab, commentSort === 'top' && styles.commentSortTabActive]}
                >
                  <Text style={[styles.commentSortTabText, commentSort === 'top' && styles.commentSortTabTextActive]}>
                    Top
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {comments.length === 0 ? (
              <View style={styles.emptyCommentsCard}>
                <Text style={styles.emptyCommentsTitle}>No comments yet</Text>
                <Text style={styles.emptyCommentsSub}>Be the first to share your thoughts on this Voice.</Text>
              </View>
            ) : (
              [...comments]
                .sort((a, b) => {
                  if (commentSort === 'top') {
                    const diff = (b.likeCount || 0) - (a.likeCount || 0)
                    if (diff !== 0) return diff
                  }
                  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                })
                .map((comment) => {
                  const author = comment.author
                  const displayName = author?.display_name || author?.username || 'User'
                  const username = author?.username || 'user'
                  const canDelete = currentUserId && (currentUserId === comment.author_id || (post && currentUserId === post.authorId))
                  return (
                    <View key={comment.id} style={styles.commentCard}>
                      <TouchableOpacity
                        style={styles.commentAvatarCircle}
                        onPress={() => author?.id && setSelectedProfileTarget({ userId: author.id })}
                      >
                        {author?.avatar_url ? (
                          <Image source={{ uri: author.avatar_url }} style={styles.commentAvatarImg} />
                        ) : (
                          <Text style={styles.commentAvatarLetter}>{displayName.charAt(0).toUpperCase()}</Text>
                        )}
                      </TouchableOpacity>

                      <View style={styles.commentBodyWrapper}>
                        <View style={styles.commentMetaRow}>
                          <TouchableOpacity onPress={() => author?.id && setSelectedProfileTarget({ userId: author.id })}>
                            <Text style={styles.commentDisplayName}>{displayName}</Text>
                          </TouchableOpacity>
                          <Text style={styles.commentUsername}>@{username}</Text>
                        </View>

                        <FormattedText
                          text={comment.content}
                          style={styles.commentText}
                          onPressMention={(u) => setSelectedProfileTarget({ username: u })}
                        />

                        <View style={styles.commentActionsRow}>
                          <TouchableOpacity
                            style={styles.replyActionBtn}
                            onPress={() => {
                              setReplyToComment({ id: comment.id, username })
                              setCommentText(`@${username} `)
                            }}
                          >
                            <Text style={styles.replyActionText}>Reply</Text>
                          </TouchableOpacity>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <TouchableOpacity
                              style={styles.commentLikeBtn}
                              onPress={() => handleToggleLikeComment(comment.id)}
                              activeOpacity={0.7}
                              accessibilityLabel={comment.isLikedByMe ? 'Unlike comment' : 'Like comment'}
                            >
                              <Heart
                                size={14}
                                color={comment.isLikedByMe ? '#ef4444' : colors.gray400}
                                fill={comment.isLikedByMe ? '#ef4444' : 'transparent'}
                              />
                              {(comment.likeCount || 0) > 0 && (
                                <Text style={[styles.commentLikeCount, comment.isLikedByMe && { color: '#ef4444', fontWeight: '700' }]}>
                                  {comment.likeCount}
                                </Text>
                              )}
                            </TouchableOpacity>

                            {canDelete && (
                              <TouchableOpacity
                                onPress={() => handleDeleteComment(comment.id)}
                                style={{ padding: 2 }}
                                accessibilityLabel="Delete comment"
                              >
                                <Trash2 size={13} color={colors.gray400} />
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      </View>
                    </View>
                  )
                })
            )}
          </View>
        </ScrollView>

        {/* Floating Reply Indicator */}
        {replyToComment && (
          <View style={styles.replyingBar}>
            <Text style={styles.replyingText}>Replying to @{replyToComment.username}</Text>
            <TouchableOpacity onPress={() => setReplyToComment(null)}>
              <Text style={styles.cancelReplyText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Comment Composer Input Bar */}
        <View style={styles.inputBarContainer}>
          <MentionSuggestions
            query={mentionQuery ?? ''}
            visible={isMentioning}
            onSelect={handleSelectMention}
          />
          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              placeholder="Write your reply... (use @ to mention)"
              placeholderTextColor={colors.gray400}
              value={commentText}
              onChangeText={setCommentText}
              multiline
              textAlignVertical="top"
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                (!commentText.trim() || submittingComment) && styles.sendBtnDisabled,
              ]}
              disabled={!commentText.trim() || submittingComment}
              onPress={handleAddComment}
            >
              {submittingComment ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Send size={16} color="#ffffff" />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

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
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#ffffff' },
  container: { flex: 1, backgroundColor: colors.gray50 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: colors.gray200,
  },
  iconBtn: { padding: 6, borderRadius: 8, backgroundColor: colors.gray100 },
  topBarTitle: { fontSize: 17, fontWeight: '700', color: colors.gray900 },

  scrollContainer: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 100 },

  commentsSection: { marginTop: 12, gap: 12 },
  commentsSectionTitle: { fontSize: 16, fontWeight: '700', color: colors.gray900, marginBottom: 4 },
  commentSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 4,
  },
  commentSortTabs: {
    flexDirection: 'row',
    backgroundColor: colors.gray100,
    borderRadius: 8,
    padding: 2,
    gap: 2,
  },
  commentSortTab: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
  },
  commentSortTabActive: {
    backgroundColor: '#ffffff',
  },
  commentSortTabText: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.gray500,
  },
  commentSortTabTextActive: {
    fontWeight: '700',
    color: colors.gray900,
  },

  emptyCommentsCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.gray200,
    gap: 4,
  },
  emptyCommentsTitle: { fontSize: 15, fontWeight: '700', color: colors.gray900 },
  emptyCommentsSub: { fontSize: 13, color: colors.gray500, textAlign: 'center' },

  commentCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.gray200,
  },
  commentAvatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.brandLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  commentAvatarImg: { width: 36, height: 36 },
  commentAvatarLetter: { fontSize: 14, fontWeight: '700', color: colors.brand },
  commentBodyWrapper: { flex: 1 },
  commentMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  commentDisplayName: { fontSize: 13, fontWeight: '700', color: colors.gray900 },
  commentUsername: { fontSize: 12, color: colors.gray500 },
  commentText: { fontSize: 14, color: colors.gray800, lineHeight: 20 },
  commentActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  replyActionBtn: { paddingVertical: 2 },
  replyActionText: { fontSize: 12, fontWeight: '600', color: colors.brand },
  commentLikeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  commentLikeCount: {
    fontSize: 11,
    color: colors.gray500,
    fontWeight: '600',
  },

  replyingBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.brandLight,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.brand + '30',
  },
  replyingText: { fontSize: 12, fontWeight: '600', color: colors.brand },
  cancelReplyText: { fontSize: 12, color: colors.gray600, fontWeight: '600' },

  inputBarContainer: { backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: colors.gray200 },
  inputBar: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 12, paddingVertical: 10, gap: 10 },
  input: {
    flex: 1,
    backgroundColor: colors.gray100,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    color: colors.gray900,
    minHeight: 38,
    maxHeight: 110,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.5 },

  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.gray900, marginBottom: 8 },
  backBtnAction: { backgroundColor: colors.brand, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  backBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
})
