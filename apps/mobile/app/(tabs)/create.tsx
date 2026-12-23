import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  Modal,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useLocalSearchParams, useRouter } from 'expo-router'
import {
  Image as ImageIcon,
  Camera,
  Smile,
  BarChart2,
  X,
  Globe,
  Users,
  Lock,
  ChevronDown,
  EyeOff,
  Scissors,
} from 'lucide-react-native'
import * as ImagePicker from 'expo-image-picker'
import { Video, ResizeMode } from 'expo-av'
import { MobileQuickVideoEditModal } from '../../components/MobileQuickVideoEditModal'
import { validateVideoDuration, type VideoEditMeta } from '@private-voices/shared'
import { supabase } from '../../lib/supabase'
import { API_BASE_URL } from '../../lib/apiConfig'
import { colors } from '../../constants/colors'
import { useTheme } from '../../context/ThemeContext'

const SAMPLE_GIFS = [
  'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2Q1Y2E0MmE5OWIyZTZjNmEzZTVjMjIxM2ZhMWRlYTUwNmNlZjJjZCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/l0HlHJGHe3yAMhdQY/giphy.gif',
  'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2Q1Y2E0MmE5OWIyZTZjNmEzZTVjMjIxM2ZhMWRlYTUwNmNlZjJjZCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/26u4cqiYI30juCOGY/giphy.gif',
  'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2Q1Y2E0MmE5OWIyZTZjNmEzZTVjMjIxM2ZhMWRlYTUwNmNlZjJjZCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/l3vR85PnGsBwu1PfG/giphy.gif',
  'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2Q1Y2E0MmE5OWIyZTZjNmEzZTVjMjIxM2ZhMWRlYTUwNmNlZjJjZCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/3o7TKSjRrfIPjeiVyM/giphy.gif',
]

const AUDIENCE_OPTIONS = [
  { id: 'everyone', label: 'Everyone', icon: Globe },
  { id: 'followers', label: 'Followers', icon: Users },
  { id: 'close_friends', label: 'Close Friends', icon: Lock },
]

export default function CreateScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ type?: string; draft?: string; masked?: string }>()
  const isStory = params.type === 'story'
  const { colors: themeColors } = useTheme()

  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(false)
  const [selectedAudience, setSelectedAudience] = useState('everyone')
  const [showAudienceModal, setShowAudienceModal] = useState(false)
  const [mediaItems, setMediaItems] = useState<string[]>([])
  const [selectedGif, setSelectedGif] = useState<string | null>(null)
  const [showGifPicker, setShowGifPicker] = useState(false)
  const [videoUri, setVideoUri] = useState<string | null>(null)
  const [videoMeta, setVideoMeta] = useState<VideoEditMeta | null>(null)
  const [showVideoEditor, setShowVideoEditor] = useState(false)
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null)
  const TOPIC_PILLS = ['Relationships', 'Career', 'Tech', 'Campus', 'Life']
  
  // Poll state
  const [showPollCreator, setShowPollCreator] = useState(false)
  const [pollOptions, setPollOptions] = useState(['', ''])

  // Masked Voice state
  const [isMasked, setIsMasked] = useState(false)
  const [maskedPersona, setMaskedPersona] = useState('Thoughtful Owl')
  const [showPersonaModal, setShowPersonaModal] = useState(false)
  const [shieldScanning, setShieldScanning] = useState(false)

  useEffect(() => {
    if (params.draft) setContent(params.draft)
    if (params.masked === '1' || params.masked === 'true') setIsMasked(true)
  }, [params.draft, params.masked])

  async function handleFytroShieldCheck() {
    if (!content.trim() || shieldScanning) return
    setShieldScanning(true)
    try {
      const apiUrl = process.env.EXPO_PUBLIC_API_URL || 'https://private-voices-web.vercel.app'
      const res = await fetch(`${apiUrl}/api/fytro/shield`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: content.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (data?.safe) {
        Alert.alert('Fytro Shield', 'No identifying personal clues detected.')
      } else if (data?.sanitizedText && data.sanitizedText !== content.trim()) {
        Alert.alert(
          'Fytro Shield Flagged Clues',
          'Apply Fytro Mask rewrite to remove potential identifying details?',
          [
            { text: 'Keep Original', style: 'cancel' },
            { text: 'Apply Rewrite', onPress: () => setContent(data.sanitizedText) },
          ]
        )
      } else {
        Alert.alert('Fytro Shield', 'Review your draft for names, workplaces, or locations.')
      }
    } catch {
      Alert.alert('Fytro Shield', 'Unable to scan right now.')
    } finally {
      setShieldScanning(false)
    }
  }

  const handleCancel = () => {
    if (content.trim() || mediaItems.length > 0 || pollOptions.some((o) => o.trim())) {
      Alert.alert(
        'Discard Post?',
        'If you leave now, your draft will be discarded.',
        [
          { text: 'Keep Editing', style: 'cancel' },
          {
            text: 'Discard',
            style: 'destructive',
            onPress: () => {
              setContent('')
              setMediaItems([])
              setShowPollCreator(false)
              router.back()
            },
          },
        ]
      )
    } else {
      router.back()
    }
  }

  const pickImage = async () => {
    if (mediaItems.length >= 4) {
      Alert.alert('Limit reached', 'You can upload up to 4 images per Voice.')
      return
    }

    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permissionResult.granted) {
      Alert.alert('Permission required', 'Permission to access gallery is required!')
      return
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      quality: 0.8,
      videoMaxDuration: 60,
    })

    if (!result.canceled) {
      const videoAsset = result.assets.find((a) => a.type === 'video')
      if (videoAsset) {
        // expo-image-picker reports duration in milliseconds
        if (typeof videoAsset.duration === 'number' && videoAsset.duration > 60500) {
          Alert.alert('Video too long', 'Videos can be at most 60 seconds long. Please choose a shorter clip.')
        } else {
          setVideoUri(videoAsset.uri)
          setVideoMeta(null)
        }
      }
      const imageAssets = result.assets.filter((a) => a.type !== 'video').map((a) => a.uri)
      if (imageAssets.length > 0) {
        setMediaItems((prev) => [...prev, ...imageAssets].slice(0, 4))
      }
    }
  }

  const openCamera = async () => {
    if (mediaItems.length >= 4) {
      Alert.alert('Limit reached', 'You can upload up to 4 images per Voice.')
      return
    }

    const permissionResult = await ImagePicker.requestCameraPermissionsAsync()
    if (!permissionResult.granted) {
      Alert.alert('Permission required', 'Permission to access camera is required!')
      return
    }

    const result = await ImagePicker.launchCameraAsync({
      quality: 0.8,
    })

    if (!result.canceled && result.assets[0]?.uri) {
      setMediaItems((prev) => [...prev, result.assets[0].uri].slice(0, 4))
    }
  }

  const removeMedia = (index: number) => {
    setMediaItems((prev) => prev.filter((_, i) => i !== index))
  }

  async function handlePublish() {
    if (!content.trim() && mediaItems.length === 0 && !videoUri && !selectedGif) return
    setLoading(true)

    const { data: user } = await supabase.auth.getUser()
    if (!user.user) {
      Alert.alert('Error', 'You must be logged in to create a post.')
      setLoading(false)
      return
    }

    if (videoUri) {
      const durationCheck = validateVideoDuration(videoMeta)
      if (!durationCheck.valid) {
        Alert.alert('Video Too Long', durationCheck.reason || 'Videos can be at most 60 seconds long.')
        setLoading(false)
        return
      }
    }

    let finalContent = content.trim()
    if (selectedGif) {
      finalContent += `\n\n![GIF](${selectedGif})`
    }
    if (!isStory && selectedTopic && !new RegExp(`#${selectedTopic}\\b`, 'i').test(finalContent)) {
      finalContent = finalContent ? `${finalContent}\n\n#${selectedTopic}` : `#${selectedTopic}`
    }
    const validPollOptions = pollOptions.filter((o) => o.trim())
    if (showPollCreator && validPollOptions.length >= 2) {
      finalContent += '\n\n📊 Poll:\n' + validPollOptions.map((o, idx) => `${idx + 1}. ${o.trim()}`).join('\n')
    }

    let uploadedUrls: string[] = []
    if (mediaItems.length > 0) {
      for (let i = 0; i < mediaItems.length; i++) {
        const uri = mediaItems[i]
        try {
          const fileExt = uri.split('.').pop()?.split('?')[0]?.toLowerCase() || 'jpg'
          const fileName = `${user.user.id}/${Date.now()}_${i}.${fileExt}`

          const response = await fetch(uri)
          const blob = await response.blob()
          const arrayBuffer = await new Response(blob).arrayBuffer()

          const { error: uploadError } = await supabase.storage
            .from('post-media')
            .upload(fileName, arrayBuffer, {
              contentType: `image/${fileExt === 'png' ? 'png' : fileExt === 'webp' ? 'webp' : 'jpeg'}`,
              upsert: true,
            })

          if (!uploadError) {
            const { data: publicUrlData } = supabase.storage
              .from('post-media')
              .getPublicUrl(fileName)
            uploadedUrls.push(publicUrlData.publicUrl)
          } else {
            console.error('Mobile upload error:', uploadError)
          }
        } catch (uploadErr) {
          console.error('Failed to read image buffer:', uploadErr)
        }
      }
    }

    let uploadedVideoUrl: string | null = null
    if (videoUri) {
      try {
        const ext = videoUri.split('.').pop()?.split('?')[0]?.toLowerCase() || 'mp4'
        const safeExt = ['mp4', 'mov', 'webm'].includes(ext) ? ext : 'mp4'
        const contentType = safeExt === 'mov' ? 'video/quicktime' : safeExt === 'webm' ? 'video/webm' : 'video/mp4'
        const vName = `${user.user.id}/video_${Date.now()}.${safeExt}`
        const formData = new FormData()
        formData.append('file', {
          uri: videoUri,
          name: `video.${safeExt}`,
          type: contentType,
        } as any)
        const { error: vErr } = await supabase.storage
          .from('post-media')
          .upload(vName, formData, {
            contentType,
            upsert: true,
          })
        if (!vErr) {
          const { data: pub } = supabase.storage.from('post-media').getPublicUrl(vName)
          uploadedVideoUrl = pub.publicUrl
        } else {
          console.error('Mobile video upload error:', vErr)
          Alert.alert('Video Upload Failed', vErr.message || 'Could not upload video. Please try a smaller MP4/MOV clip.')
          setLoading(false)
          return
        }
      } catch (e: any) {
        console.error('Failed to upload video:', e)
        Alert.alert('Video Upload Failed', e?.message || 'Could not read or upload this video.')
        setLoading(false)
        return
      }
    }

    if (selectedGif && !uploadedUrls.includes(selectedGif)) {
      uploadedUrls.push(selectedGif)
    }

    if (isStory) {
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      const { error } = await supabase.from('stories').insert({
        author_id: user.user.id,
        content: content.trim() || null,
        media_url: uploadedUrls[0] || null,
        expires_at: expiresAt,
      })

      setLoading(false)
      if (error) {
        Alert.alert('Story post failed', error.message)
      } else {
        setContent('')
        setMediaItems([])
        router.back()
      }
      return
    }

    let insertPayload: any = {
      author_id: user.user.id,
      content: finalContent || (uploadedVideoUrl ? '🎥 Video post' : uploadedUrls.length > 0 ? 'Voice attachment' : ''),
      image_urls: uploadedUrls,
    }

    if (uploadedVideoUrl) {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData?.session?.access_token
      if (token && API_BASE_URL) {
        const valRes = await fetch(`${API_BASE_URL}/api/video/validate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ videoUrl: uploadedVideoUrl, videoMeta }),
        }).catch(() => null)

        if (valRes && !valRes.ok) {
          const valData = await valRes.json().catch(() => ({}))
          Alert.alert('Video Too Long', valData.error || 'Videos can be at most 60 seconds long.')
          setLoading(false)
          return
        }
      }

      insertPayload.video_url = uploadedVideoUrl
      if (videoMeta) insertPayload.video_meta = videoMeta
    }

    if (isMasked) {
      insertPayload.is_masked = true
      insertPayload.masked_persona = maskedPersona
    }

    let { data: newPost, error } = await supabase
      .from('posts')
      .insert(insertPayload)
      .select('id')
      .single()

    // Resilient fallback if schema cache hasn't reloaded
    if (error && /is_masked|masked_persona|video_url|video_meta/i.test(error.message)) {
      const fallbackPayload = {
        author_id: user.user.id,
        content: isMasked ? `🎭 [Masked Voice: ${maskedPersona}]\n${finalContent}` : (finalContent || (uploadedUrls.length > 0 ? 'Voice attachment' : '')),
        image_urls: uploadedUrls,
      }
      const retry = await supabase
        .from('posts')
        .insert(fallbackPayload)
        .select('id')
        .single()
      newPost = retry.data
      error = retry.error
    }

    if (!error && newPost && showPollCreator && validPollOptions.length >= 2) {
      const { data: newPoll } = await supabase
        .from('polls')
        .insert({
          post_id: newPost.id,
          question: content.trim() ? (content.length > 50 ? content.slice(0, 50) + '...' : content) : 'Community Poll',
        })
        .select('id')
        .single()

      if (newPoll) {
        const optionRows = validPollOptions.map((opt, idx) => ({
          poll_id: newPoll.id,
          option_text: opt.trim(),
          option_order: idx,
          vote_count: 0,
        }))
        await supabase.from('poll_options').insert(optionRows)
      }
    }

    setLoading(false)

    if (error) {
      Alert.alert('Post failed', error.message)
    } else {
      setContent('')
      setMediaItems([])
      setShowPollCreator(false)
      setPollOptions(['', ''])
      router.back()
    }
  }

  const audienceLabel = AUDIENCE_OPTIONS.find((a) => a.id === selectedAudience)?.label || 'Everyone'

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        {/* Top Header Bar */}
        <View style={styles.header}>
          <TouchableOpacity onPress={handleCancel} style={styles.headerBtn}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>

          <Text style={[styles.headerTitle, { color: themeColors.textPrimary }]}>
            {isStory ? 'New 24h Story 📸' : 'New Voice'}
          </Text>

          <TouchableOpacity
            style={[
              styles.postBtn,
              isStory ? { backgroundColor: '#ec4899' } : null,
              (!content.trim() && mediaItems.length === 0 && !videoUri) || loading ? styles.disabledBtn : null,
            ]}
            onPress={handlePublish}
            disabled={(!content.trim() && mediaItems.length === 0 && !videoUri) || loading}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text style={styles.postBtnText}>{isStory ? 'Share Story' : 'Post'}</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Composer Main Body */}
        <ScrollView
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          {/* User Header & Audience Selector */}
          <View style={styles.userInfoRow}>
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarText}>G</Text>
            </View>
            <View style={styles.userDetails}>
              <Text style={styles.displayName}>Ghost</Text>
              <TouchableOpacity
                style={styles.audienceBadge}
                onPress={() => setShowAudienceModal(true)}
              >
                <Globe size={12} color={colors.brand} />
                <Text style={styles.audienceText}>{audienceLabel}</Text>
                <ChevronDown size={12} color={colors.brand} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Autogrow Text Input */}
          <TextInput
            style={styles.input}
            multiline
            textAlignVertical="top"
            placeholder="What's on your mind? Speak freely..."
            placeholderTextColor={colors.gray400}
            value={content}
            onChangeText={setContent}
            maxLength={500}
          />

          {/* 1-tap Topic Pills */}
          {!isStory && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingVertical: 8, alignItems: 'center' }}
            >
              <Text style={{ fontSize: 11, fontWeight: '600', color: colors.gray400, marginRight: 4 }}>Topic:</Text>
              {TOPIC_PILLS.map((topic) => {
                const active = selectedTopic === topic
                return (
                  <TouchableOpacity
                    key={topic}
                    onPress={() => setSelectedTopic(active ? null : topic)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: active ? colors.brand : colors.gray100,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#fff' : colors.gray700 }}>
                      #{topic}
                    </Text>
                  </TouchableOpacity>
                )
              })}
            </ScrollView>
          )}

          {/* Media Previews */}
          {mediaItems.length > 0 && (
            <ScrollView horizontal style={styles.mediaContainer} showsHorizontalScrollIndicator={false}>
              {mediaItems.map((uri, idx) => (
                <View key={idx} style={styles.mediaItemWrapper}>
                  <Image source={{ uri }} style={styles.mediaThumbnail} />
                  <TouchableOpacity style={styles.removeMediaBtn} onPress={() => removeMedia(idx)}>
                    <X size={14} color="#fff" />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          )}

          {/* Video Preview with Quick Edit */}
          {videoUri && (
            <View style={styles.videoPreviewBox}>
              <Video
                source={{ uri: videoUri }}
                style={styles.videoPreviewPlayer}
                resizeMode={ResizeMode.CONTAIN}
                shouldPlay={false}
                isMuted={videoMeta?.muted ?? false}
                useNativeControls
              />
              <TouchableOpacity
                style={styles.editVideoBtn}
                onPress={() => setShowVideoEditor(true)}
              >
                <Scissors size={13} color="#fff" />
                <Text style={styles.editVideoText}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.removeMediaBtn}
                onPress={() => {
                  setVideoUri(null)
                  setVideoMeta(null)
                }}
              >
                <X size={14} color="#fff" />
              </TouchableOpacity>
            </View>
          )}

          {videoUri && (
            <MobileQuickVideoEditModal
              visible={showVideoEditor}
              videoUri={videoUri}
              initialMeta={videoMeta}
              onCancel={() => setShowVideoEditor(false)}
              onSave={(meta) => {
                setVideoMeta(meta)
                setShowVideoEditor(false)
              }}
            />
          )}

          {/* Poll Creator */}
          {showPollCreator && (
            <View style={styles.pollCard}>
              <View style={styles.pollHeader}>
                <Text style={styles.pollTitle}>Create a Poll</Text>
                <TouchableOpacity onPress={() => setShowPollCreator(false)}>
                  <X size={16} color={colors.gray500} />
                </TouchableOpacity>
              </View>
              {pollOptions.map((opt, idx) => (
                <TextInput
                  key={idx}
                  style={styles.pollInput}
                  placeholder={`Option ${idx + 1}`}
                  placeholderTextColor={colors.gray400}
                  value={opt}
                  onChangeText={(val) => {
                    const newOpts = [...pollOptions]
                    newOpts[idx] = val
                    setPollOptions(newOpts)
                  }}
                />
              ))}
              {pollOptions.length < 4 && (
                <TouchableOpacity
                  style={styles.addPollOptionBtn}
                  onPress={() => setPollOptions([...pollOptions, ''])}
                >
                  <Text style={styles.addPollOptionText}>+ Add Option</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Masked Voices Active Banner */}
          {isMasked && (
            <View style={styles.maskedBanner}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <View style={styles.maskIconCircle}>
                  <EyeOff size={16} color="#ffffff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.maskedBannerTitle}>Posting as {maskedPersona}</Text>
                  <TouchableOpacity
                    onPress={handleFytroShieldCheck}
                    disabled={shieldScanning || !content.trim()}
                    style={{ marginTop: 4 }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#7c3aed' }}>
                      {shieldScanning ? 'Scanning with Fytro...' : '🛡️ Scan draft with Fytro Shield'}
                    </Text>
                  </TouchableOpacity>
                  <Text style={styles.maskedBannerSubtitle}>Your real identity and profile are hidden</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.personaBtn}
                onPress={() => setShowPersonaModal(true)}
              >
                <Text style={styles.personaBtnText}>Change</Text>
              </TouchableOpacity>
            </View>
          )}

          {selectedGif && (
            <View style={{ marginHorizontal: 16, marginBottom: 12, position: 'relative', borderRadius: 14, overflow: 'hidden' }}>
              <Image source={{ uri: selectedGif }} style={{ width: '100%', height: 190, borderRadius: 14 }} resizeMode="cover" />
              <TouchableOpacity
                onPress={() => setSelectedGif(null)}
                style={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  backgroundColor: 'rgba(0,0,0,0.65)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={16} color="#ffffff" />
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>

        {/* Bottom Attachment Toolbar & Character Counter */}
        <View style={styles.toolbarContainer}>
          <View style={styles.toolbar}>
            <TouchableOpacity style={styles.toolbarItem} onPress={pickImage}>
              <ImageIcon size={22} color={colors.gray600} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.toolbarItem} onPress={openCamera}>
              <Camera size={22} color={colors.gray600} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.toolbarItem}
              onPress={() => setShowGifPicker(true)}
            >
              <Text style={styles.gifBadge}>GIF</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.toolbarItem}
              onPress={() => Alert.alert('Emoji', 'Use system keyboard for emoji!')}
            >
              <Smile size={22} color={colors.gray600} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.toolbarItem}
              onPress={() => setShowPollCreator(!showPollCreator)}
            >
              <BarChart2 size={22} color={colors.gray600} />
            </TouchableOpacity>

            {/* Mask Toggle Button */}
            <TouchableOpacity
              style={[styles.toolbarItem, isMasked && styles.maskedToolbarActive]}
              onPress={() => setIsMasked(!isMasked)}
            >
              <EyeOff size={20} color={isMasked ? '#7e22ce' : colors.gray600} />
            </TouchableOpacity>
          </View>

          <Text style={styles.charCounter}>{content.length} / 500</Text>
        </View>
      </KeyboardAvoidingView>

      {/* Audience Selector Modal */}
      <Modal visible={showAudienceModal} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setShowAudienceModal(false)}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Who can see this Voice?</Text>
            {AUDIENCE_OPTIONS.map((opt) => {
              const IconComp = opt.icon
              const isSelected = selectedAudience === opt.id
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.audienceOption, isSelected && styles.audienceOptionSelected]}
                  onPress={() => {
                    setSelectedAudience(opt.id)
                    setShowAudienceModal(false)
                  }}
                >
                  <IconComp size={18} color={isSelected ? colors.brand : colors.gray600} />
                  <Text
                    style={[
                      styles.audienceOptionText,
                      isSelected && styles.audienceOptionTextSelected,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              )
            })}
          </View>
        </TouchableOpacity>
      </Modal>
      {/* Masked Persona Selector Modal */}
      <Modal visible={showPersonaModal} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setShowPersonaModal(false)}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Choose a Masked Persona</Text>
            {[
              { id: 'Thoughtful Owl', label: '🦉 Thoughtful Owl', desc: 'For philosophy & deep reflections' },
              { id: 'Quiet Thinker', label: '🌙 Quiet Thinker', desc: 'For late-night musings' },
              { id: 'Curious Fox', label: '🦊 Curious Fox', desc: 'For unconventional questions' },
              { id: 'Gentle Breeze', label: '🍃 Gentle Breeze', desc: 'For empathy & advice' },
              { id: 'Masked Voice', label: '🎭 Masked Voice', desc: 'Standard anonymous persona' },
            ].map((p) => {
              const isSelected = maskedPersona === p.id
              return (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.audienceOption, isSelected && styles.audienceOptionSelected]}
                  onPress={() => {
                    setMaskedPersona(p.id)
                    setShowPersonaModal(false)
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.audienceOptionText, isSelected && styles.audienceOptionTextSelected]}>
                      {p.label}
                    </Text>
                    <Text style={{ fontSize: 11, color: colors.gray500, marginTop: 2 }}>{p.desc}</Text>
                  </View>
                </TouchableOpacity>
              )
            })}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* GIF Picker Modal */}
      <Modal
        visible={showGifPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowGifPicker(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setShowGifPicker(false)}
        >
          <View style={styles.modalContent}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={styles.modalTitle}>Select a GIF</Text>
              <TouchableOpacity onPress={() => setShowGifPicker(false)}>
                <X size={20} color={colors.gray600} />
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {SAMPLE_GIFS.map((gifUrl, idx) => (
                <TouchableOpacity
                  key={idx}
                  onPress={() => {
                    setSelectedGif(gifUrl)
                    setShowGifPicker(false)
                  }}
                  style={{ width: '48%', height: 110, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.gray100 }}
                  activeOpacity={0.8}
                >
                  <Image source={{ uri: gifUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray100,
  },
  headerBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  cancelText: {
    fontSize: 16,
    color: colors.gray600,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.gray900,
  },
  postBtn: {
    backgroundColor: colors.brand,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
  },
  disabledBtn: {
    opacity: 0.5,
  },
  postBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: 16,
  },
  userInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  avatarPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  userDetails: {
    justifyContent: 'center',
  },
  displayName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.gray900,
    marginBottom: 2,
  },
  audienceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  audienceText: {
    fontSize: 12,
    color: colors.brand,
    fontWeight: '500',
  },
  input: {
    fontSize: 17,
    color: colors.gray900,
    minHeight: 120,
    textAlignVertical: 'top',
    lineHeight: 24,
  },
  mediaContainer: {
    flexDirection: 'row',
    marginTop: 12,
    marginBottom: 12,
  },
  mediaItemWrapper: {
    position: 'relative',
    marginRight: 8,
  },
  mediaThumbnail: {
    width: 90,
    height: 90,
    borderRadius: 12,
  },
  removeMediaBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 10,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pollCard: {
    backgroundColor: colors.gray50,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.gray200,
  },
  pollHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  pollTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.gray800,
  },
  pollInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.gray300,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: colors.gray900,
    marginBottom: 6,
  },
  addPollOptionBtn: {
    paddingVertical: 6,
    alignItems: 'center',
  },
  addPollOptionText: {
    color: colors.brand,
    fontSize: 13,
    fontWeight: '500',
  },
  toolbarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.gray100,
    backgroundColor: '#ffffff',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  toolbarItem: {
    padding: 4,
  },
  gifBadge: {
    fontSize: 12,
    fontWeight: 'bold',
    color: colors.gray600,
    borderWidth: 1.5,
    borderColor: colors.gray600,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  charCounter: {
    fontSize: 12,
    color: colors.gray500,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.gray900,
    marginBottom: 16,
  },
  audienceOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 12,
  },
  audienceOptionSelected: {
    backgroundColor: '#EEF2FF',
  },
  audienceOptionText: {
    fontSize: 15,
    color: colors.gray700,
  },
  audienceOptionTextSelected: {
    color: colors.brand,
    fontWeight: '600',
  },
  maskedToolbarActive: {
    backgroundColor: '#f3e8ff',
    borderRadius: 8,
  },
  videoPreviewBox: {
    position: 'relative',
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
    height: 220,
    marginBottom: 14,
  },
  videoPreviewPlayer: { width: '100%', height: '100%' },
  editVideoBtn: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  editVideoText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  maskedBanner: {
    marginTop: 14,
    backgroundColor: '#faf5ff',
    borderWidth: 1,
    borderColor: '#e9d5ff',
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  maskIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#7e22ce',
    alignItems: 'center',
    justifyContent: 'center',
  },
  maskedBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#581c87',
  },
  maskedBannerSubtitle: {
    fontSize: 11,
    color: '#7e22ce',
    marginTop: 1,
  },
  personaBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d8b4fe',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  personaBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#7e22ce',
  },
})

