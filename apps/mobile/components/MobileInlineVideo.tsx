import React, { useState } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, Pressable } from 'react-native'
import { useRouter } from 'expo-router'
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av'
import { Volume2, VolumeX } from 'lucide-react-native'
import type { Post } from '@private-voices/shared'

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
}: MobileInlineVideoProps) {
  const router = useRouter()
  const [muted, setMuted] = useState(true)
  const [remainingMs, setRemainingMs] = useState(0)

  const onPlaybackStatusUpdate = (status: AVPlaybackStatus) => {
    if (!status.isLoaded || !status.durationMillis) return
    setRemainingMs(Math.max(0, status.durationMillis - (status.positionMillis || 0)))
  }

  const openReels = () => {
    router.push({ pathname: '/reels', params: { v: post.id } } as any)
  }

  return (
    <Pressable style={styles.wrap} onPress={openReels}>
      <Video
        source={{ uri: post.videoUrl || '' }}
        style={styles.video}
        resizeMode={ResizeMode.CONTAIN}
        shouldPlay={true}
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
