import React, { useRef, useState } from 'react'
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av'
import { Volume2, VolumeX, Crop, Play, Minus, Plus, Captions, Type, Settings, Bookmark, Sparkles, Check } from 'lucide-react-native'
import type { VideoCropAspect, VideoEditMeta } from '@private-voices/shared'

interface MobileQuickVideoEditModalProps {
  visible: boolean
  videoUri: string
  initialMeta?: VideoEditMeta | null
  onCancel: () => void
  onSave: (meta: VideoEditMeta) => void
}

const ASPECTS: Array<{ id: VideoCropAspect; label: string }> = [
  { id: '3:4', label: '3:4' },
  { id: '1:1', label: '1:1' },
  { id: '4:3', label: '4:3' },
  { id: '3:2', label: '3:2' },
  { id: '2:3', label: '2:3' },
  { id: 'custom', label: 'Custom' },
]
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
  const [aspect, setAspect] = useState<VideoCropAspect>(
    initialMeta?.aspect && ASPECTS.some((a) => a.id === initialMeta.aspect) ? initialMeta.aspect : '3:4'
  )
  const [customW, setCustomW] = useState(String(initialMeta?.customAspect?.width ?? 4))
  const [customH, setCustomH] = useState(String(initialMeta?.customAspect?.height ?? 5))
  const [voiceMask, setVoiceMask] = useState<'original' | 'deep' | 'soft'>(initialMeta?.voiceMask ?? 'original')
  const [paused, setPaused] = useState(false)
  const [captionsEnabled, setCaptionsEnabled] = useState(initialMeta?.captionsEnabled ?? false)
  const [captionText, setCaptionText] = useState(initialMeta?.captionText ?? '')
  const [overlayText, setOverlayText] = useState(initialMeta?.overlayText ?? '')
  const [coverSource, setCoverSource] = useState<'frame' | 'fytro'>(initialMeta?.coverSource ?? 'frame')
  const [loop, setLoop] = useState(initialMeta?.loop ?? true)
  const [hdQuality, setHdQuality] = useState(initialMeta?.hdQuality ?? true)
  const [activePanel, setActivePanel] = useState<'none' | 'captions' | 'text' | 'settings'>('none')
  const [savedFlash, setSavedFlash] = useState(false)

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

  const parsedW = Math.max(1, Number(customW) || 4)
  const parsedH = Math.max(1, Number(customH) || 5)
  const previewAspectRatio =
    aspect === '1:1'
      ? 1
      : aspect === '4:3'
      ? 4 / 3
      : aspect === '3:4'
      ? 3 / 4
      : aspect === '3:2'
      ? 3 / 2
      : aspect === '2:3'
      ? 2 / 3
      : aspect === 'custom'
      ? parsedW / parsedH
      : 3 / 4

  const buildMeta = (): VideoEditMeta => ({
    trimStart,
    trimEnd: trimEnd || Math.floor(duration),
    muted,
    aspect,
    customAspect: aspect === 'custom' ? { width: parsedW, height: parsedH } : null,
    voiceMask,
    captionsEnabled,
    captionText: captionText.trim() || null,
    overlayText: overlayText.trim() || null,
    coverSource,
    loop,
    hdQuality,
  })

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onCancel}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onCancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Edit Video</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity
              style={[styles.pill, { paddingVertical: 6 }]}
              onPress={() => {
                setSavedFlash(true)
                setTimeout(() => setSavedFlash(false), 1500)
              }}
            >
              {savedFlash ? <Check size={13} color="#34d399" /> : <Bookmark size={13} color="#fff" />}
              <Text style={styles.pillText}>{savedFlash ? 'Saved' : 'Save'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.doneBtn} onPress={() => onSave(buildMeta())}>
              <Text style={styles.doneText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Video Preview */}
        <Pressable style={styles.previewWrap} onPress={() => setPaused((p) => !p)}>
          <Video
            ref={videoRef}
            source={{ uri: videoUri }}
            style={[styles.video, { aspectRatio: previewAspectRatio, maxHeight: '100%' }]}
            resizeMode={ResizeMode.COVER}
            shouldPlay={!paused}
            isLooping={loop}
            isMuted={muted}
            rate={voiceMask === 'deep' ? 0.88 : voiceMask === 'soft' ? 1.12 : 1}
            onPlaybackStatusUpdate={onPlaybackStatusUpdate}
          />
          {!!overlayText.trim() && (
            <View pointerEvents="none" style={{ position: 'absolute', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.68)' }}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>{overlayText}</Text>
            </View>
          )}
          {captionsEnabled && (
            <View pointerEvents="none" style={{ position: 'absolute', bottom: 16, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.75)' }}>
              <Text style={{ color: '#fff', fontSize: 12 }}>{captionText.trim() || 'Auto-captions enabled'}</Text>
            </View>
          )}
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

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
              <Crop size={14} color="#a1a1aa" />
              {ASPECTS.map((opt) => (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.pill, aspect === opt.id && styles.pillActive]}
                  onPress={() => setAspect(opt.id)}
                >
                  <Text style={styles.pillText}>{opt.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {aspect === 'custom' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TextInput
                  value={customW}
                  onChangeText={setCustomW}
                  keyboardType="number-pad"
                  style={{ width: 42, backgroundColor: 'rgba(255,255,255,0.1)', color: '#fff', borderRadius: 8, textAlign: 'center', paddingVertical: 4, fontSize: 12 }}
                />
                <Text style={styles.pillText}>:</Text>
                <TextInput
                  value={customH}
                  onChangeText={setCustomH}
                  keyboardType="number-pad"
                  style={{ width: 42, backgroundColor: 'rgba(255,255,255,0.1)', color: '#fff', borderRadius: 8, textAlign: 'center', paddingVertical: 4, fontSize: 12 }}
                />
              </View>
            )}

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

            <TouchableOpacity
              style={[styles.pill, coverSource === 'fytro' && styles.pillActive]}
              onPress={() => setCoverSource((c) => (c === 'fytro' ? 'frame' : 'fytro'))}
            >
              <Sparkles size={13} color="#c4b5fd" />
              <Text style={styles.pillText}>{coverSource === 'fytro' ? 'Cover (Fytro) ✓' : 'Cover (Fytro)'}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.pill, captionsEnabled && styles.pillActive]}
              onPress={() => {
                setCaptionsEnabled((c) => !c)
                setActivePanel((p) => (p === 'captions' ? 'none' : 'captions'))
              }}
            >
              <Captions size={13} color="#fff" />
              <Text style={styles.pillText}>Captions</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.pill, (!!overlayText.trim() || activePanel === 'text') && styles.pillActive]}
              onPress={() => setActivePanel((p) => (p === 'text' ? 'none' : 'text'))}
            >
              <Type size={13} color="#fff" />
              <Text style={styles.pillText}>Text</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.pill, activePanel === 'settings' && styles.pillActive]}
              onPress={() => setActivePanel((p) => (p === 'settings' ? 'none' : 'settings'))}
            >
              <Settings size={13} color="#fff" />
              <Text style={styles.pillText}>Settings</Text>
            </TouchableOpacity>
          </View>

          {activePanel === 'captions' && (
            <TextInput
              value={captionText}
              onChangeText={(t) => {
                setCaptionText(t)
                if (!captionsEnabled) setCaptionsEnabled(true)
              }}
              placeholder="Enter or edit captions..."
              placeholderTextColor="#71717a"
              style={{ backgroundColor: 'rgba(255,255,255,0.08)', color: '#fff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 }}
            />
          )}

          {activePanel === 'text' && (
            <TextInput
              value={overlayText}
              onChangeText={setOverlayText}
              placeholder="Add on-video text overlay..."
              placeholderTextColor="#71717a"
              style={{ backgroundColor: 'rgba(255,255,255,0.08)', color: '#fff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 }}
            />
          )}

          {activePanel === 'settings' && (
            <View style={styles.pillsRow}>
              <TouchableOpacity style={[styles.pill, loop && styles.pillActive]} onPress={() => setLoop((l) => !l)}>
                <Text style={styles.pillText}>{loop ? 'Loop: On' : 'Loop: Off'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.pill, hdQuality && styles.pillActive]} onPress={() => setHdQuality((h) => !h)}>
                <Text style={styles.pillText}>{hdQuality ? 'HD: On' : 'HD: Off'}</Text>
              </TouchableOpacity>
            </View>
          )}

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
