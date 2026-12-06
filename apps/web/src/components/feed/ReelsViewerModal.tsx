'use client'

import React, { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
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
  Flag,
  Link2,
  Languages,
  ChevronUp,
  ChevronDown,
} from 'lucide-react'
import type { Post } from '@private-voices/shared'
import { needsTranslation } from '@private-voices/shared'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { useWebTheme } from '@/context/WebThemeContext'

interface ReelsViewerModalProps {
  posts: Post[]
  initialPostId: string
  currentUserId?: string | null
  onClose: () => void
  onPostUpdate?: (postId: string, patch: Partial<Post>) => void
}

function formatRemaining(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const s = Math.floor(seconds)
  const mins = Math.floor(s / 60)
  const secs = s % 60
  return `-${mins}:${secs.toString().padStart(2, '0')}`
}

const SPEEDS = [1, 1.25, 1.5, 2] as const

export default function ReelsViewerModal({
  posts,
  initialPostId,
  currentUserId,
  onClose,
  onPostUpdate,
}: ReelsViewerModalProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const touchStartYRef = useRef<number | null>(null)
  const initialIdx = Math.max(
    0,
    posts.findIndex((p) => p.id === initialPostId)
  )
  const [activeIndex, setActiveIndex] = useState(initialIdx)
  const [muted, setMuted] = useState(false)
  const [speedIdx, setSpeedIdx] = useState(0)

  const goToIndex = (idx: number) => {
    const el = containerRef.current
    if (!el) return
    const clamped = Math.max(0, Math.min(posts.length - 1, idx))
    setActiveIndex(clamped)
    el.scrollTo({ top: clamped * el.clientHeight, behavior: 'smooth' })
  }

  // Scroll to initial video on mount
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    el.scrollTo({ top: initialIdx * el.clientHeight, behavior: 'auto' })
  }, [initialIdx])

  // Keyboard navigation (Escape closes, ArrowUp/ArrowDown switches videos)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowDown') {
        e.preventDefault()
        goToIndex(activeIndex + 1)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        goToIndex(activeIndex - 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, activeIndex, posts.length])

  const handleScroll = () => {
    const el = containerRef.current
    if (!el || el.clientHeight === 0) return
    const idx = Math.round(el.scrollTop / el.clientHeight)
    if (idx !== activeIndex && idx >= 0 && idx < posts.length) {
      setActiveIndex(idx)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black text-white select-none">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        onTouchStart={(e) => {
          touchStartYRef.current = e.touches[0]?.clientY ?? null
        }}
        onTouchEnd={(e) => {
          if (touchStartYRef.current === null) return
          const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current
          const delta = touchStartYRef.current - endY
          touchStartYRef.current = null
          if (delta > 50 && activeIndex < posts.length - 1) goToIndex(activeIndex + 1)
          else if (delta < -50 && activeIndex > 0) goToIndex(activeIndex - 1)
        }}
        className="h-full w-full overflow-y-scroll snap-y snap-mandatory no-scrollbar"
      >
        {posts.map((post, idx) => (
          <ReelSlide
            key={post.id}
            post={post}
            isActive={idx === activeIndex}
            currentUserId={currentUserId}
            muted={muted}
            speed={SPEEDS[speedIdx]}
            onToggleMute={() => setMuted((m) => !m)}
            onCycleSpeed={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
            onClose={onClose}
            onPostUpdate={onPostUpdate}
          />
        ))}
      </div>

      {posts.length > 1 && (
        <div className="hidden sm:flex flex-col gap-2 fixed right-5 top-1/2 -translate-y-1/2 z-30">
          <button
            onClick={() => goToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 backdrop-blur-xs transition-opacity"
            aria-label="Previous video"
          >
            <ChevronUp size={20} />
          </button>
          <button
            onClick={() => goToIndex(activeIndex + 1)}
            disabled={activeIndex >= posts.length - 1}
            className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 backdrop-blur-xs transition-opacity"
            aria-label="Next video"
          >
            <ChevronDown size={20} />
          </button>
        </div>
      )}
    </div>
  )
}

function ReelSlide({
  post,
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
  isActive: boolean
  currentUserId?: string | null
  muted: boolean
  speed: number
  onToggleMute: () => void
  onCycleSpeed: () => void
  onClose: () => void
  onPostUpdate?: (postId: string, patch: Partial<Post>) => void
}) {
  const supabase = createSupabaseBrowserClient()
  const slideRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  const [paused, setPaused] = useState(false)
  const [duration, setDuration] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [showMenu, setShowMenu] = useState(false)
  const [showOverlay, setShowOverlay] = useState(true)

  // Engagement state
  const [liked, setLiked] = useState(post.isLikedByMe)
  const [likeCount, setLikeCount] = useState(post.likeCount || 0)
  const [reposted, setReposted] = useState(post.isRepostedByMe)
  const [repostCount, setRepostCount] = useState(post.repostCount)
  const [saved, setSaved] = useState(post.isSavedByMe)
  const [commentCount, setCommentCount] = useState(post.commentCount)
  const [following, setFollowing] = useState(false)
  const { language } = useWebTheme()
  const [translatedCaption, setTranslatedCaption] = useState<string | null>(null)
  const [showTranslated, setShowTranslated] = useState(false)
  const [translating, setTranslating] = useState(false)
  const [fillMode, setFillMode] = useState(true)

  // Half-sheet comments
  const [showComments, setShowComments] = useState(false)
  const [comments, setComments] = useState<any[]>([])
  const [loadingComments, setLoadingComments] = useState(false)
  const [newComment, setNewComment] = useState('')
  const [submittingComment, setSubmittingComment] = useState(false)

  const isOwner = !!currentUserId && currentUserId === post.authorId
  const displayName = post.isMasked
    ? post.maskedPersona || 'Masked Voice'
    : post.author?.displayName || post.author?.username || 'Member'
  const authorName = post.isMasked
    ? post.maskedPersona || 'Masked Voice'
    : `@${post.author?.username || 'user'}`

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    v.muted = muted
    v.playbackRate = speed
  }, [muted, speed])

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (isActive) {
      v.play().then(() => setPaused(false)).catch(() => {})
    } else {
      v.pause()
      v.currentTime = 0
      setPaused(true)
    }
  }, [isActive])

  // Check follow status
  useEffect(() => {
    if (!currentUserId || isOwner || post.isMasked || !post.authorId) return
    supabase
      .from('follows')
      .select('id')
      .eq('follower_id', currentUserId)
      .eq('following_id', post.authorId)
      .maybeSingle()
      .then(({ data }) => setFollowing(!!data))
  }, [currentUserId, isOwner, post.isMasked, post.authorId, supabase])

  const togglePlay = () => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) {
      v.play().catch(() => {})
      setPaused(false)
    } else {
      v.pause()
      setPaused(true)
    }
  }

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = videoRef.current
    if (!v || !duration) return
    const next = Number(e.target.value)
    v.currentTime = next
    setCurrentTime(next)
  }

  const handleFullscreen = () => {
    const el = slideRef.current
    if (!el) return
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {})
    } else {
      el.requestFullscreen?.().catch(() => {})
    }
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
    if (next) {
      await supabase.from('likes').insert({ post_id: post.id, user_id: currentUserId })
    } else {
      await supabase.from('likes').delete().eq('post_id', post.id).eq('user_id', currentUserId)
    }
  }

  const toggleRepost = async () => {
    if (!currentUserId) return
    const next = !reposted
    setReposted(next)
    const nextCount = Math.max(0, repostCount + (next ? 1 : -1))
    setRepostCount(nextCount)
    onPostUpdate?.(post.id, { isRepostedByMe: next, repostCount: nextCount })
    if (next) {
      await supabase.from('reposts').insert({ post_id: post.id, user_id: currentUserId })
    } else {
      await supabase.from('reposts').delete().eq('post_id', post.id).eq('user_id', currentUserId)
    }
  }

  const toggleSave = async () => {
    if (!currentUserId) return
    const next = !saved
    setSaved(next)
    onPostUpdate?.(post.id, { isSavedByMe: next })
    if (next) {
      await supabase.from('saved_posts').insert({ post_id: post.id, user_id: currentUserId })
    } else {
      await supabase.from('saved_posts').delete().eq('post_id', post.id).eq('user_id', currentUserId)
    }
  }

  const handleShare = async () => {
    const url = `${window.location.origin}/feed?post=${post.id}`
    if (navigator.share) {
      await navigator.share({ title: 'Private Voices Video', text: post.content, url }).catch(() => {})
    } else {
      await navigator.clipboard.writeText(url).catch(() => {})
    }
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

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentUserId || !newComment.trim() || submittingComment) return
    setSubmittingComment(true)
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
    setSubmittingComment(false)
  }

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div
      ref={slideRef}
      className="relative h-full w-full snap-start flex flex-col justify-between bg-black overflow-hidden"
    >
      {/* Top bar */}
      <div
        onClick={(e) => {
          e.stopPropagation()
          setShowOverlay(false)
        }}
        className={`absolute top-0 inset-x-0 z-20 flex items-center justify-between px-4 pt-4 pb-10 bg-gradient-to-b from-black/70 to-transparent transition-opacity duration-200 ${
          showOverlay ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          onClick={(e) => {
            e.stopPropagation()
            onClose()
          }}
          className="p-2 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-xs"
          aria-label="Back"
        >
          <ArrowLeft size={22} />
        </button>

        <div className="relative" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => setShowMenu((v) => !v)}
            className="p-2 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-xs"
            aria-label="Video options"
          >
            <MoreVertical size={20} />
          </button>
          {showMenu && (
            <div className="absolute right-0 top-full mt-2 w-44 rounded-2xl bg-zinc-900 border border-white/10 shadow-2xl p-1.5 text-sm">
              <button
                onClick={() => {
                  setShowMenu(false)
                  handleShare()
                }}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/10 flex items-center gap-2"
              >
                <Link2 size={15} /> Copy link
              </button>
              <button
                onClick={() => {
                  setShowMenu(false)
                  toggleSave()
                }}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/10 flex items-center gap-2"
              >
                <Bookmark size={15} /> {saved ? 'Unsave' : 'Save'}
              </button>
              <button
                onClick={() => {
                  setShowMenu(false)
                  onClose()
                }}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/10 flex items-center gap-2 text-rose-400"
              >
                <Flag size={15} /> Report
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Video */}
      <div
        className="flex-1 flex items-center justify-center relative min-h-0"
        onClick={() => setShowOverlay((v) => !v)}
        onDoubleClick={() => {
          if (!liked) toggleResonate()
        }}
      >
        <video
          ref={videoRef}
          src={post.videoUrl || ''}
          playsInline
          loop
          muted={muted}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
          className={`h-full w-full max-w-lg ${fillMode ? 'object-cover' : 'object-contain'}`}
        />
        {paused && showOverlay && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              togglePlay()
            }}
            className="absolute inset-0 flex items-center justify-center"
            aria-label="Play video"
          >
            <div className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center">
              <Play size={28} fill="white" />
            </div>
          </button>
        )}
      </div>

      {/* Right Vertical Engagement Column */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute right-3 bottom-28 z-20 flex flex-col items-center gap-4 text-xs text-white/90 transition-opacity duration-200 ${
          showOverlay ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button onClick={openComments} className="flex flex-col items-center gap-1 hover:text-white">
          <MessageCircle size={22} />
          <span>{commentCount}</span>
        </button>

        <button
          onClick={toggleRepost}
          className={`flex flex-col items-center gap-1 ${reposted ? 'text-emerald-400 font-semibold' : 'hover:text-white'}`}
        >
          <Repeat size={22} />
          <span>{repostCount}</span>
        </button>

        <button
          onClick={toggleResonate}
          className={`flex flex-col items-center gap-1 ${liked ? 'text-amber-300 font-semibold' : 'hover:text-white'}`}
        >
          <Sparkles size={22} fill={liked ? 'currentColor' : 'none'} />
          <span>{likeCount > 0 ? likeCount : 'Resonate'}</span>
        </button>

        {isOwner && (
          <div className="flex flex-col items-center gap-1 text-violet-300 font-semibold" title="Author views">
            <BarChart2 size={21} />
            <span>{post.viewCount || 0}</span>
          </div>
        )}

        <button
          onClick={toggleSave}
          className={`flex flex-col items-center gap-1 ${saved ? 'text-violet-400' : 'hover:text-white'}`}
          aria-label="Save"
        >
          <Bookmark size={21} fill={saved ? 'currentColor' : 'none'} />
        </button>

        <button onClick={handleShare} className="flex flex-col items-center gap-1 hover:text-white" aria-label="Share">
          <Share2 size={21} />
        </button>
      </div>

      {/* Bottom Creator, Caption & Playback Controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute bottom-0 inset-x-0 z-20 max-w-lg w-full mx-auto px-4 pb-4 pt-12 bg-gradient-to-t from-black via-black/80 to-transparent space-y-3 transition-opacity duration-200 ${
          showOverlay ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="pr-14 space-y-2">
          {/* Creator info */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {post.isMasked || !post.author?.avatarUrl ? (
                <div className="w-9 h-9 rounded-full bg-violet-600/40 border border-white/20 flex items-center justify-center text-sm font-bold shrink-0">
                  {post.isMasked ? '🎭' : (post.author?.username || 'U').charAt(0).toUpperCase()}
                </div>
              ) : (
                <Image
                  src={post.author.avatarUrl}
                  alt={authorName}
                  width={36}
                  height={36}
                  className="w-9 h-9 rounded-full object-cover border border-white/20 shrink-0"
                />
              )}
              <div className="min-w-0">
                <div className="font-bold text-sm truncate leading-tight">{displayName}</div>
                {!post.isMasked && <div className="text-xs text-white/60 truncate">{authorName}</div>}
              </div>
            </div>

            {!isOwner && !post.isMasked && (
              <button
                onClick={toggleFollow}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors shrink-0 ${
                  following
                    ? 'bg-white/15 text-white border border-white/20'
                    : 'bg-white text-black hover:bg-white/90'
                }`}
              >
                {following ? 'Following' : 'Follow'}
              </button>
            )}
          </div>

          {/* Caption */}
          {post.content && (
            <div className="space-y-1">
              <p
                onClick={() => setExpanded((v) => !v)}
                className={`text-sm text-white/95 leading-snug cursor-pointer ${
                  expanded ? '' : 'line-clamp-2'
                }`}
              >
                {showTranslated && translatedCaption ? translatedCaption : post.content}
              </p>
              {(showTranslated || needsTranslation(post.content, language)) && (
                <button
                  onClick={async () => {
                    if (translatedCaption) {
                      setShowTranslated((v) => !v)
                      return
                    }
                    setTranslating(true)
                    try {
                      const res = await fetch('/api/translate', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ text: post.content, targetLanguage: language }),
                      })
                      const data = await res.json()
                      if (data.translatedText) {
                        setTranslatedCaption(data.translatedText)
                        setShowTranslated(true)
                      }
                    } finally {
                      setTranslating(false)
                    }
                  }}
                  disabled={translating}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:underline"
                >
                  <Languages size={11} />
                  <span>{translating ? 'Translating...' : showTranslated ? 'Show original' : 'Translate'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scrub bar + playback controls */}
        <div className="space-y-1.5 pt-1">
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={currentTime}
            onChange={handleSeek}
            style={{
              background: `linear-gradient(to right, #ffffff ${progressPct}%, rgba(255,255,255,0.28) ${progressPct}%)`,
            }}
            className="w-full h-1 rounded-full appearance-none cursor-pointer accent-white"
          />

          <div className="flex items-center justify-between text-xs text-white/80">
            <div className="flex items-center gap-3">
              <button onClick={togglePlay} aria-label={paused ? 'Play' : 'Pause'}>
                {paused ? <Play size={16} fill="white" /> : <Pause size={16} fill="white" />}
              </button>
              <span className="tabular-nums text-[11px]">
                {formatRemaining((duration || 0) - currentTime)}
              </span>
            </div>

            <div className="flex items-center gap-4">
              <button onClick={onCycleSpeed} className="font-bold text-[11px] px-1.5 py-0.5 rounded bg-white/10">
                {speed}x
              </button>
              <button onClick={onToggleMute} aria-label={muted ? 'Unmute' : 'Mute'}>
                {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
              <button onClick={() => setFillMode((f) => !f)} className="text-[11px] font-semibold text-white/75 hover:text-white">
                {fillMode ? 'Fit' : 'Fill'}
              </button>
              <button onClick={handleFullscreen} aria-label="Fullscreen">
                <Maximize2 size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Half-sheet Comments Drawer (video keeps playing above) */}
      {showComments && (
        <div
          className="absolute inset-0 z-30 flex flex-col justify-end bg-black/40"
          onClick={() => setShowComments(false)}
        >
          <div
            className="h-[52%] w-full max-w-lg mx-auto bg-[#100c22] border-t border-white/15 rounded-t-3xl flex flex-col p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="font-bold text-sm">Comments ({commentCount})</h3>
              <button onClick={() => setShowComments(false)} className="p-1 text-white/60 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-3">
              {loadingComments ? (
                <p className="text-xs text-white/50 text-center py-6">Loading comments...</p>
              ) : comments.length === 0 ? (
                <p className="text-xs text-white/50 text-center py-6">No comments yet. Start the conversation.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex gap-2.5 text-xs">
                    <div className="w-7 h-7 rounded-full bg-violet-600/30 flex items-center justify-center font-bold shrink-0">
                      {(c.author?.username || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <span className="font-bold text-white">@{c.author?.username || 'user'}</span>
                      <p className="text-white/85 mt-0.5 leading-relaxed">{c.content}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {currentUserId && (
              <form onSubmit={handleAddComment} className="pt-2 border-t border-white/10 flex gap-2">
                <input
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Write a reply..."
                  className="flex-1 bg-white/10 border border-white/10 rounded-full px-4 py-2 text-xs text-white placeholder-white/45 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newComment.trim() || submittingComment}
                  className="w-9 h-9 rounded-full bg-violet-600 flex items-center justify-center disabled:opacity-40"
                >
                  <Send size={14} />
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
