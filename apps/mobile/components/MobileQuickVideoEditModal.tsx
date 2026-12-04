import React, { useRef, useState } from 'react'
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av'
import { Volume2, VolumeX, Crop, Play, Minus, Plus } from 'lucide-react-native'
import type { VideoEditMeta } from '@private-voices/shared'

interface MobileQuickVideoEditModalProps {
  visible: boolean
  videoUri: string
  initialMeta?: VideoEditMeta | null
  onCancel: () => void
  onSave: (meta: VideoEditMeta) => void
}

const ASPECTS: Array<'original' | '9:16' | '16:9'> = ['original', '9:16', '16:9']
const VOICES: Array<{ id: 'original' | 'deep' | 'soft'; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: 'deep', label: 'Deep Mask' },
  { id: 'soft', label: 'Soft Pitch' },
]

function fmt(sec: number) {
  const s = Math.max(0, Math.floor(sec))
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`
}

export function MobileQuickVideoEditModal({
  visible,
  videoUri,
  initialMeta,
  onCancel,
  onSave,
}: MobileQuickVideoEditModalProps) {
  const videoRef = useRef<Video>(null)
  const [duration, setDuration] = useState(0)
  const [trimStart, setTrimStart] = useState(initialMeta?.trimStart ?? 0)
  const [trimEnd, setTrimEnd] = useState(initialMeta?.trimEnd ?? 0)
  const [muted, setMuted] = useState(initialMeta?.muted ?? false)
  const [aspect, setAspect] = useState<'original' | '9:16' | '16:9'>(initialMeta?.aspect ?? 'original')
  const [voiceMask, setVoiceMask] = useState<'original' | 'deep' | 'soft'>(initialMeta?.voiceMask ?? 'original')
  const [paused, setPaused] = useState(false)

  const onPlaybackStatusUpdate = (status: AVPlaybackStatus) => {
    if (!status.isLoaded) return
    const dur = (status.durationMillis || 0) / 1000
    if (dur > 0 && duration === 0) {
      setDuration(dur)
      if (!initialMeta?.trimEnd || initialMeta.trimEnd > dur) {
        setTrimEnd(Math.floor(dur))
      }
    }
    const pos = (status.positionMillis || 0) / 1000
    const end = trimEnd > trimStart ? trimEnd : dur
    if (end > 0 && pos >= end) {
      videoRef.current?.setPositionAsync(trimStart * 1000).catch(() => {})
    }
  }

  const rate = voiceMask === 'deep' ? 0.88 : voiceMask === 'soft' ? 1.12 : 1

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onCancel}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onCancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Edit Video</Text>
          <TouchableOpacity
            style={styles.doneBtn}
            onPress={() =>
              onSave({
                trimStart,
                trimEnd: trimEnd || Math.floor(duration),
                muted,
                aspect,
                voiceMask,
              })
            }
          >
            <Text style={styles.doneText}>Done</Text>
          </TouchableOpacity>
        </View>

        {/* Video Preview */}
        <Pressable style={styles.previewWrap} onPress={() => setPaused((p) => !p)}>
          <Video
            ref={videoRef}
            source={{ uri: videoUri }}
            style={styles.video}
            resizeMode={aspect === 'original' ? ResizeMode.CONTAIN : ResizeMode.COVER}
            shouldPlay={!paused}
            isLooping
            isMuted={muted}
            rate={rate}
            onPlaybackStatusUpdate={onPlaybackStatusUpdate}
          />
          {paused && (
            <View style={styles.playOverlay}>
              <View style={styles.playCircle}>
                <Play size={26} color="#fff" fill="#fff" />
              </View>
            </View>
          )}
        </Pressable>

        {/* Controls */}
        <View style={styles.controls}>
          <View style={styles.pillsRow}>
            <TouchableOpacity
              style={[styles.pill, muted && styles.pillMuted]}
              onPress={() => setMuted((m) => !m)}
            >
              {muted ? <VolumeX size={14} color="#fecdd3" /> : <Volume2 size={14} color="#fff" />}
              <Text style={styles.pillText}>{muted ? 'Muted' : 'Sound On'}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.pill}
              onPress={() => setAspect((a) => ASPECTS[(ASPECTS.indexOf(a) + 1) % ASPECTS.length])}
            >
              <Crop size={14} color="#fff" />
              <Text style={styles.pillText}>{aspect === 'original' ? 'Original' : aspect}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.pill, voiceMask !== 'original' && styles.pillActive]}
              onPress={() =>
                setVoiceMask((v) => {
                  const idx = VOICES.findIndex((o) => o.id === v)
                  return VOICES[(idx + 1) % VOICES.length].id
                })
              }
            >
              <Text style={styles.pillText}>
                🎭 Voice: {VOICES.find((v) => v.id === voiceMask)?.label}
              </Text>
            </TouchableOpacity>
          </View>

          {duration > 0 && (
            <View style={styles.trimBox}>
              <View style={styles.trimHeader}>
                <Text style={styles.trimLabel}>Trim Clip</Text>
                <Text style={styles.trimRange}>
                  {fmt(trimStart)} – {fmt(trimEnd || duration)}
                </Text>
              </View>
              <View style={styles.trimSteppers}>
                <View style={styles.stepper}>
                  <Text style={styles.stepTitle}>Start: {fmt(trimStart)}</Text>
                  <View style={styles.stepBtns}>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setTrimStart((s) => Math.max(0, s - 1))}
                    >
                      <Minus size={14} color="#fff" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setTrimStart((s) => Math.min((trimEnd || duration) - 1, s + 1))}
                    >
                      <Plus size={14} color="#fff" />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.stepper}>
                  <Text style={styles.stepTitle}>End: {fmt(trimEnd || duration)}</Text>
                  <View style={styles.stepBtns}>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setTrimEnd((e) => Math.max(trimStart + 1, (e || duration) - 1))}
                    >
                      <Minus size={14} color="#fff" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setTrimEnd((e) => Math.min(Math.floor(duration), (e || duration) + 1))}
                    >
                      <Plus size={14} color="#fff" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  cancelText: { color: 'rgba(255,255,255,0.75)', fontSize: 15 },
  title: { color: '#fff', fontSize: 16, fontWeight: '700' },
  doneBtn: { backgroundColor: '#7c3aed', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16 },
  doneText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  previewWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  video: { width: '100%', height: '100%' },
  playOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center' },
  playCircle: { width: 58, height: 58, borderRadius: 29, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  controls: {
    padding: 16,
    backgroundColor: '#090714',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    gap: 12,
  },
  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  pillActive: { backgroundColor: 'rgba(124,58,237,0.28)', borderColor: 'rgba(167,139,250,0.5)' },
  pillMuted: { backgroundColor: 'rgba(244,63,94,0.2)', borderColor: 'rgba(244,63,94,0.45)' },
  pillText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  trimBox: { gap: 8 },
  trimHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  trimLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  trimRange: { color: '#c4b5fd', fontSize: 12, fontWeight: '700' },
  trimSteppers: { flexDirection: 'row', gap: 12 },
  stepper: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepTitle: { color: '#fff', fontSize: 12, fontWeight: '600' },
  stepBtns: { flexDirection: 'row', gap: 6 },
  stepBtn: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
})
