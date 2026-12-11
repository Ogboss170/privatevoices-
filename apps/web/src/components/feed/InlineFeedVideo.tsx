'use client'

import React, { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import type { Post } from '@private-voices/shared'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import ReelsViewerModal from './ReelsViewerModal'
import { fetchReelsQueue } from '@/lib/reelsQueue'

interface InlineFeedVideoProps {
  post: Post
  currentUserId?: string
  onPostUpdate?: (postId: string, patch: Partial<Post>) => void
}

function formatCountdown(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const s = Math.floor(seconds)
  const mins = Math.floor(s / 60)
  const secs = s % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

export default function InlineFeedVideo({
  post,
  currentUserId,
  onPostUpdate,
}: InlineFeedVideoProps): React.JSX.Element {
  const videoRef = useRef<HTMLVideoElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const [muted, setMuted] = useState(true)
  const [duration, setDuration] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)
  const [reelsOpen, setReelsOpen] = useState(false)
  const [queue, setQueue] = useState<Post[]>([post])

  // Auto-play muted when 60% of the card enters the viewport; pause when scrolled past
  useEffect(() => {
    const el = wrapRef.current
    const v = videoRef.current
    if (!el || !v) return

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6 && !reelsOpen) {
          v.play().catch(() => {})
        } else {
          v.pause()
        }
      },
      { threshold: [0, 0.6] }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [reelsOpen])

  const openReels = async () => {
    videoRef.current?.pause()
    setQueue([post])
    setReelsOpen(true)

    try {
      const extra = await fetchReelsQueue(createSupabaseBrowserClient(), post.id, currentUserId)
      if (extra.length > 0) setQueue([post, ...extra])
    } catch {
      // keep single post queue
    }
  }

  const remaining = duration > 0 ? Math.max(0, duration - currentTime) : 0

  return (
    <>
      <div
        ref={wrapRef}
        onClick={openReels}
        className="mx-3.5 my-2.5 relative rounded-2xl overflow-hidden bg-black max-h-[460px] border border-gray-200 dark:border-slate-800 cursor-pointer group"
      >
        <video
          ref={videoRef}
          src={post.videoUrl || ''}
          muted={muted}
          playsInline
          loop
          preload="metadata"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
          className="w-full max-h-[460px] object-contain mx-auto"
        />

        {/* Bottom-left countdown duration pill */}
        {duration > 0 && (
          <div className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-semibold tabular-nums pointer-events-none">
            {formatCountdown(remaining)}
          </div>
        )}

        {/* Bottom-right mute toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setMuted((m) => !m)
          }}
          className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition-colors"
          aria-label={muted ? 'Unmute video' : 'Mute video'}
        >
          {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>
      </div>

      {reelsOpen && (
        <ReelsViewerModal
          posts={queue}
          initialPostId={post.id}
          currentUserId={currentUserId}
          onClose={() => setReelsOpen(false)}
          onPostUpdate={onPostUpdate}
        />
      )}
    </>
  )
}
