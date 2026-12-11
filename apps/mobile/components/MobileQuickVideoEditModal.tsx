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
  Switch,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av'
import {
  Volume2,
  VolumeX,
  Crop,
  Play,
  Minus,
  Plus,
  Captions,
  Type,
  Settings,
  Sparkles,
  Check,
  Scissors,
  X,
  Image as ImageIcon,
} from 'lucide-react-native'
import type { VideoCropAspect, VideoEditMeta } from '@private-voices/shared'

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true)
}

const MAX_VIDEO_SECONDS = 60

interface MobileQuickVideoEditModalProps {
  visible: boolean
  videoUri: string
  initialMeta?: VideoEditMeta | null
  onCancel: () => void
  onSave: (meta: VideoEditMeta) => void
}

type ToolId = 'trim' | 'crop' | 'text' | 'captions' | 'cover' | 'sound' | 'settings'

const ASPECTS: Array<{ id: VideoCropAspect; label: string }> = [
  { id: 'original', label: 'Original' },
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
  const [position, setPosition] = useState(0)
  const [trimStart, setTrimStart] = useState(initialMeta?.trimStart ?? 0)
  const [trimEnd, setTrimEnd] = useState(initialMeta?.trimEnd ?? 0)
  const [muted, setMuted] = useState(initialMeta?.muted ?? false)
  const [aspect, setAspect] = useState<VideoCropAspect>(
    initialMeta?.aspect && ASPECTS.some((a) => a.id === initialMeta.aspect) ? initialMeta.aspect : 'original'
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
  const [activeTool, setActiveTool] = useState<ToolId | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)

  const selectTool = (id: ToolId) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
    setActiveTool((cur) => (cur === id ? null : id))
  }

  const onPlaybackStatusUpdate = (status: AVPlaybackStatus) => {
    if (!status.isLoaded) return
    const dur = (status.durationMillis || 0) / 1000
    if (dur > 0 && duration === 0) {
      setDuration(dur)
      if (!initialMeta?.trimEnd || initialMeta.trimEnd > dur) {
        setTrimEnd(Math.min(Math.floor(dur), MAX_VIDEO_SECONDS))
      }
    }
    const pos = (status.positionMillis || 0) / 1000
    setPosition(pos)
    const end = trimEnd > trimStart ? trimEnd : dur
    if (end > 0 && pos >= end) {
      videoRef.current?.setPositionAsync(trimStart * 1000).catch(() => {})
    }
  }

  const parsedW = Math.max(1, Number(customW) || 4)
  const parsedH = Math.max(1, Number(customH) || 5)
  const previewAspectRatio: number | undefined =
    aspect === 'original'
      ? undefined
      : aspect === '1:1'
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
      : undefined

  const effectiveEnd = trimEnd > trimStart ? trimEnd : Math.floor(duration)
  const clipLength = Math.max(0, effectiveEnd - trimStart)

  const buildMeta = (): VideoEditMeta => ({
    trimStart,
    trimEnd: Math.min(trimStart + MAX_VIDEO_SECONDS, effectiveEnd),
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

  const tools: Array<{ id: ToolId; label: string; Icon: any; active: boolean }> = [
    { id: 'trim', label: 'Trim', Icon: Scissors, active: trimStart > 0 || (trimEnd > 0 && trimEnd < Math.floor(duration)) },
    { id: 'crop', label: 'Crop', Icon: Crop, active: aspect !== 'original' },
    { id: 'text', label: 'Text', Icon: Type, active: !!overlayText.trim() },
    { id: 'captions', label: 'Captions', Icon: Captions, active: captionsEnabled },
    { id: 'cover', label: 'Cover', Icon: ImageIcon, active: coverSource === 'fytro' },
    { id: 'sound', label: 'Sound', Icon: muted ? VolumeX : Volume2, active: muted || voiceMask !== 'original' },
    { id: 'settings', label: 'Settings', Icon: Settings, active: false },
  ]

  const selStartPct = duration > 0 ? (trimStart / duration) * 100 : 0
  const selEndPct = duration > 0 ? (effectiveEnd / duration) * 100 : 100
  const playPct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onCancel}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onCancel} hitSlop={10}>
            <X size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.title}>Edit video</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TouchableOpacity
              style={styles.ghostBtn}
              onPress={() => {
                setSavedFlash(true)
                setTimeout(() => setSavedFlash(false), 1500)
              }}
            >
              {savedFlash ? <Check size={13} color="#34d399" /> : null}
              <Text style={styles.ghostText}>{savedFlash ? 'Saved' : 'Save'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.doneBtn} onPress={() => onSave(buildMeta())}>
              <Text style={styles.doneText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Video Preview */}
        <Pressable style={styles.previewWrap} onPress={() => setPaused((p) => !p)}>
          <View style={[styles.videoFrame, previewAspectRatio ? { aspectRatio: previewAspectRatio } : { width: '100%', height: '100%' }]}>
            <Video
              ref={videoRef}
              source={{ uri: videoUri }}
              style={StyleSheet.absoluteFill}
              resizeMode={aspect === 'original' ? ResizeMode.CONTAIN : ResizeMode.COVER}
              shouldPlay={!paused}
              isLooping={loop}
              isMuted={muted}
              rate={voiceMask === 'deep' ? 0.88 : voiceMask === 'soft' ? 1.12 : 1}
              onPlaybackStatusUpdate={onPlaybackStatusUpdate}
            />
            {!!overlayText.trim() && (
              <View pointerEvents="none" style={styles.overlayTextWrap}>
                <Text style={styles.overlayText}>{overlayText}</Text>
              </View>
            )}
            {captionsEnabled && (
              <View pointerEvents="none" style={styles.captionWrap}>
                <Text style={styles.captionText}>{captionText.trim() || 'Auto-captions enabled'}</Text>
              </View>
            )}
            {paused && (
              <View style={styles.playOverlay} pointerEvents="none">
                <View style={styles.playCircle}>
                  <Play size={26} color="#fff" fill="#fff" />
                </View>
              </View>
            )}
            <View pointerEvents="none" style={styles.durationPill}>
              <Text style={styles.durationPillText}>
                {fmt(clipLength)} / {fmt(MAX_VIDEO_SECONDS)}
              </Text>
            </View>
            <View pointerEvents="none" style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${playPct}%` }]} />
            </View>
          </View>
        </Pressable>

        {/* Tool Panel */}
        {activeTool && (
          <View style={styles.panel}>
            <View style={styles.grabber} />

            {activeTool === 'trim' && duration > 0 && (
              <View style={{ gap: 10 }}>
                <View style={styles.trimHeader}>
                  <Text style={styles.trimLabel}>Trim (max {MAX_VIDEO_SECONDS}s)</Text>
                  <Text style={styles.trimRange}>
                    {fmt(trimStart)} – {fmt(effectiveEnd)} · {fmt(clipLength)}
                  </Text>
                </View>
                <View style={styles.trimTrack}>
                  <View
                    style={[
                      styles.trimSelection,
                      { left: `${selStartPct}%`, width: `${Math.max(0, selEndPct - selStartPct)}%` },
                    ]}
                  />
                </View>
                <View style={styles.trimSteppers}>
                  <View style={styles.stepper}>
                    <Text style={styles.stepTitle}>Start {fmt(trimStart)}</Text>
                    <View style={styles.stepBtns}>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => setTrimStart((s) => Math.max(0, s - 1))}
                      >
                        <Minus size={14} color="#fff" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => {
                          const next = Math.min(effectiveEnd - 1, trimStart + 1)
                          setTrimStart(next)
                        }}
                      >
                        <Plus size={14} color="#fff" />
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={styles.stepper}>
                    <Text style={styles.stepTitle}>End {fmt(effectiveEnd)}</Text>
                    <View style={styles.stepBtns}>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => setTrimEnd(Math.max(trimStart + 1, effectiveEnd - 1))}
                      >
                        <Minus size={14} color="#fff" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() =>
                          setTrimEnd(
                            Math.min(Math.floor(duration), trimStart + MAX_VIDEO_SECONDS, effectiveEnd + 1)
                          )
                        }
                      >
                        <Plus size={14} color="#fff" />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </View>
            )}

            {activeTool === 'crop' && (
              <View style={{ gap: 12 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {ASPECTS.map((opt) => (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.chip, aspect === opt.id && styles.chipActive]}
                      onPress={() => setAspect(opt.id)}
                    >
                      <Text style={[styles.chipText, aspect === opt.id && styles.chipTextActive]}>{opt.label}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                {aspect === 'custom' && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    <TextInput value={customW} onChangeText={setCustomW} keyboardType="number-pad" style={styles.ratioInput} />
                    <Text style={styles.chipText}>:</Text>
                    <TextInput value={customH} onChangeText={setCustomH} keyboardType="number-pad" style={styles.ratioInput} />
                  </View>
                )}
              </View>
            )}

            {activeTool === 'text' && (
              <TextInput
                value={overlayText}
                onChangeText={setOverlayText}
                placeholder="Add text to your video..."
                placeholderTextColor="#71717a"
                maxLength={80}
                autoFocus
                style={styles.input}
              />
            )}

            {activeTool === 'captions' && (
              <View style={{ gap: 10 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.rowLabel}>Show captions</Text>
                  <Switch
                    value={captionsEnabled}
                    onValueChange={setCaptionsEnabled}
                    trackColor={{ false: '#3f3f46', true: '#7c3aed' }}
                  />
                </View>
                <TextInput
                  value={captionText}
                  onChangeText={(t) => {
                    setCaptionText(t)
                    if (!captionsEnabled) setCaptionsEnabled(true)
                  }}
                  placeholder="Type your captions..."
                  placeholderTextColor="#71717a"
                  style={styles.input}
                />
              </View>
            )}

            {activeTool === 'cover' && (
              <View style={{ gap: 10 }}>
                <Text style={styles.trimLabel}>Choose how your cover is picked</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.chip, { flex: 1, alignItems: 'center' }, coverSource === 'frame' && styles.chipActive]}
                    onPress={() => setCoverSource('frame')}
                  >
                    <Text style={[styles.chipText, coverSource === 'frame' && styles.chipTextActive]}>First frame</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.chip,
                      { flex: 1, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 },
                      coverSource === 'fytro' && styles.chipActive,
                    ]}
                    onPress={() => setCoverSource('fytro')}
                  >
                    <Sparkles size={13} color={coverSource === 'fytro' ? '#000' : '#c4b5fd'} />
                    <Text style={[styles.chipText, coverSource === 'fytro' && styles.chipTextActive]}>Cover (Fytro)</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {activeTool === 'sound' && (
              <View style={{ gap: 12 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.rowLabel}>Original audio</Text>
                  <Switch
                    value={!muted}
                    onValueChange={(v) => setMuted(!v)}
                    trackColor={{ false: '#3f3f46', true: '#7c3aed' }}
                  />
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {VOICES.map((v) => (
                    <TouchableOpacity
                      key={v.id}
                      style={[styles.chip, { flex: 1, alignItems: 'center' }, voiceMask === v.id && styles.chipActive]}
                      onPress={() => setVoiceMask(v.id)}
                    >
                      <Text style={[styles.chipText, voiceMask === v.id && styles.chipTextActive]}>{v.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {activeTool === 'settings' && (
              <View style={{ gap: 12 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.rowLabel}>Loop playback</Text>
                  <Switch value={loop} onValueChange={setLoop} trackColor={{ false: '#3f3f46', true: '#7c3aed' }} />
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.rowLabel}>HD quality</Text>
                  <Switch value={hdQuality} onValueChange={setHdQuality} trackColor={{ false: '#3f3f46', true: '#7c3aed' }} />
                </View>
              </View>
            )}
          </View>
        )}

        {/* Instagram-style Tool Bar */}
        <View style={styles.toolbar}>
          {tools.map(({ id, label, Icon, active }) => {
            const selected = activeTool === id
            return (
              <TouchableOpacity key={id} style={styles.toolItem} onPress={() => selectTool(id)} activeOpacity={0.8}>
                <View style={[styles.toolCircle, selected && styles.toolCircleActive]}>
                  <Icon size={20} color={selected ? '#000' : '#fff'} />
                  {active && !selected && <View style={styles.toolDot} />}
                </View>
                <Text style={[styles.toolLabel, selected && { color: '#fff' }]}>{label}</Text>
              </TouchableOpacity>
            )
          })}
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
  },
  title: { color: '#fff', fontSize: 15, fontWeight: '700' },
  ghostBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6 },
  ghostText: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '600' },
  doneBtn: { backgroundColor: '#7c3aed', paddingHorizontal: 16, paddingVertical: 7, borderRadius: 18 },
  doneText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  previewWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  videoFrame: {
    maxWidth: '100%',
    maxHeight: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#09090b',
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlayTextWrap: {
    position: 'absolute',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  overlayText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  captionWrap: {
    position: 'absolute',
    bottom: 22,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.72)',
  },
  captionText: { color: '#fff', fontSize: 12 },
  playOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center' },
  playCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  durationPill: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  durationPillText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  progressTrack: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.2)' },
  progressFill: { height: 3, backgroundColor: '#fff' },
  panel: {
    backgroundColor: '#0c0a14',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 16,
    gap: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)' },
  trimHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  trimLabel: { color: 'rgba(255,255,255,0.65)', fontSize: 12 },
  trimRange: { color: '#c4b5fd', fontSize: 12, fontWeight: '700' },
  trimTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  trimSelection: { position: 'absolute', top: 0, bottom: 0, backgroundColor: '#8b5cf6', borderRadius: 4 },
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
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  chipActive: { backgroundColor: '#fff' },
  chipText: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#000' },
  ratioInput: {
    width: 52,
    backgroundColor: 'rgba(255,255,255,0.1)',
    color: '#fff',
    borderRadius: 10,
    textAlign: 'center',
    paddingVertical: 6,
    fontSize: 14,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    color: '#fff',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowLabel: { color: '#fff', fontSize: 14 },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    backgroundColor: '#000',
  },
  toolItem: { alignItems: 'center', gap: 4, paddingHorizontal: 2 },
  toolCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolCircleActive: { backgroundColor: '#fff' },
  toolDot: { position: 'absolute', top: 3, right: 3, width: 8, height: 8, borderRadius: 4, backgroundColor: '#a78bfa' },
  toolLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 10, fontWeight: '500' },
})
