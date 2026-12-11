import React, { useState } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, Pressable } from 'react-native'
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av'
import { Volume2, VolumeX } from 'lucide-react-native'
import type { Post } from '@private-voices/shared'
import { supabase } from '../lib/supabase'
import { MobileReelsModal } from './MobileReelsModal'
import { fetchReelsQueue } from '../lib/reelsQueue'

interface MobileInlineVideoProps {
  post: Post
  currentUserId?: string | null
  onPostUpdate?: (postId: string, patch: Partial<Post>) => void
}

function formatCountdown(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0:00'
  const totalSec = Math.floor(ms / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

export function MobileInlineVideo({
  post,
  currentUserId,
  onPostUpdate,
}: MobileInlineVideoProps) {
  const [muted, setMuted] = useState(true)
  const [remainingMs, setRemainingMs] = useState(0)
  const [reelsOpen, setReelsOpen] = useState(false)
  const [queue, setQueue] = useState<Post[]>([post])

  const onPlaybackStatusUpdate = (status: AVPlaybackStatus) => {
    if (!status.isLoaded || !status.durationMillis) return
    setRemainingMs(Math.max(0, status.durationMillis - (status.positionMillis || 0)))
  }

  const openReels = async () => {
    setQueue([post])
    setReelsOpen(true)
    try {
      const extra = await fetchReelsQueue(supabase, post.id, currentUserId)
      if (extra.length > 0) setQueue([post, ...extra])
    } catch {
      // keep single post queue
    }
  }

  return (
    <>
      <Pressable style={styles.wrap} onPress={openReels}>
        <Video
          source={{ uri: post.videoUrl || '' }}
          style={styles.video}
          resizeMode={ResizeMode.CONTAIN}
          shouldPlay={!reelsOpen}
          isLooping
          isMuted={muted}
          onPlaybackStatusUpdate={onPlaybackStatusUpdate}
        />

        {remainingMs > 0 && (
          <View style={styles.durationPill}>
            <Text style={styles.durationText}>{formatCountdown(remainingMs)}</Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.muteBtn}
          onPress={() => setMuted((m) => !m)}
          hitSlop={8}
          accessibilityLabel={muted ? 'Unmute video' : 'Mute video'}
        >
          {muted ? <VolumeX size={15} color="#fff" /> : <Volume2 size={15} color="#fff" />}
        </TouchableOpacity>
      </Pressable>

      <MobileReelsModal
        visible={reelsOpen}
        posts={queue}
        initialPostId={post.id}
        currentUserId={currentUserId}
        onClose={() => setReelsOpen(false)}
        onPostUpdate={onPostUpdate}
      />
    </>
  )
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: 14,
    marginVertical: 8,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
    height: 360,
    position: 'relative',
  },
  video: { width: '100%', height: '100%' },
  durationPill: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  durationText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  muteBtn: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
