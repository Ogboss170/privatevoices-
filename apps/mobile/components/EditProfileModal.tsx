import React, { useState } from 'react'
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Switch,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native'
import { X, Lock, Globe, Camera, Trash2 } from 'lucide-react-native'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { supabase } from '../lib/supabase'
import { colors } from '../constants/colors'

interface EditProfileModalProps {
  visible: boolean
  initialProfile: {
    displayName: string
    bio: string | null
    isPrivate: boolean
    avatarUrl?: string | null
  }
  onClose: () => void
  onUpdated: () => void
}

function base64ToUint8Array(base64: string): Uint8Array {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '')
  const len = clean.length
  let bufferLength = (len * 3) / 4
  if (clean[len - 1] === '=') bufferLength--
  if (clean[len - 2] === '=') bufferLength--

  const bytes = new Uint8Array(bufferLength)
  let p = 0
  for (let i = 0; i < len; i += 4) {
    const e1 = chars.indexOf(clean[i])
    const e2 = chars.indexOf(clean[i + 1])
    const e3 = chars.indexOf(clean[i + 2])
    const e4 = chars.indexOf(clean[i + 3])
    bytes[p++] = (e1 << 2) | (e2 >> 4)
    if (e3 !== -1 && clean[i + 2] !== '=') bytes[p++] = ((e2 & 15) << 4) | (e3 >> 2)
    if (e4 !== -1 && clean[i + 3] !== '=') bytes[p++] = ((e3 & 3) << 6) | e4
  }
  return bytes
}

export function EditProfileModal({
  visible,
  initialProfile,
  onClose,
  onUpdated,
}: EditProfileModalProps) {
  const [displayName, setDisplayName] = useState(initialProfile.displayName)
  const [bio, setBio] = useState(initialProfile.bio ?? '')
  const [isPrivate, setIsPrivate] = useState(initialProfile.isPrivate)
  const [avatarUri, setAvatarUri] = useState<string | null>(initialProfile.avatarUrl || null)
  const [avatarBase64, setAvatarBase64] = useState<string | null>(null)
  const [removeAvatar, setRemoveAvatar] = useState(false)
  const [loading, setLoading] = useState(false)

  const handlePickAvatar = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permissionResult.granted) {
      Alert.alert('Permission required', 'Permission to access gallery is required!')
      return
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
    })

    if (!result.canceled && result.assets[0]?.uri) {
      setAvatarUri(result.assets[0].uri)
      setAvatarBase64(result.assets[0].base64 || null)
      setRemoveAvatar(false)
    }
  }

  const handleTakePhoto = async () => {
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync()
    if (!permissionResult.granted) {
      Alert.alert('Permission required', 'Camera access is required to take a profile photo.')
      return
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
    })

    if (!result.canceled && result.assets[0]?.uri) {
      setAvatarUri(result.assets[0].uri)
      setAvatarBase64(result.assets[0].base64 || null)
      setRemoveAvatar(false)
    }
  }

  const handleRemoveAvatar = () => {
    setAvatarUri(null)
    setAvatarBase64(null)
    setRemoveAvatar(true)
  }

  async function handleSave() {
    if (!displayName.trim()) return
    setLoading(true)

    const { data: user } = await supabase.auth.getUser()
    if (!user.user) {
      setLoading(false)
      return
    }

    let uploadedAvatarUrl: string | null = removeAvatar ? null : (initialProfile.avatarUrl || null)

    if (avatarUri && avatarUri !== initialProfile.avatarUrl && !removeAvatar) {
      try {
        const fileExt = avatarUri.split('.').pop()?.split('?')[0]?.toLowerCase() || 'jpg'
        const safeExt = ['png', 'jpg', 'jpeg', 'webp'].includes(fileExt) ? fileExt : 'jpg'
        const fileName = `${user.user.id}/avatar_${Date.now()}.${safeExt}`

        let payloadData: ArrayBuffer | Uint8Array
        if (avatarBase64) {
          payloadData = base64ToUint8Array(avatarBase64)
        } else {
          const response = await fetch(avatarUri)
          const blob = await response.blob()
          payloadData = await new Response(blob).arrayBuffer()
        }

        const contentType = `image/${safeExt === 'png' ? 'png' : safeExt === 'webp' ? 'webp' : 'jpeg'}`
        let bucketUsed = 'avatars'
        let uploadRes = await supabase.storage
          .from('avatars')
          .upload(fileName, payloadData, {
            contentType,
            upsert: true,
          })

        if (uploadRes.error) {
          bucketUsed = 'post-media'
          uploadRes = await supabase.storage
            .from('post-media')
            .upload(fileName, payloadData, {
              contentType,
              upsert: true,
            })
        }

        if (uploadRes.error || !uploadRes.data) {
          setLoading(false)
          Alert.alert('Photo upload failed', uploadRes.error?.message || 'Could not upload profile photo.')
          return
        }

        const { data: publicUrlData } = supabase.storage
          .from(bucketUsed)
          .getPublicUrl(uploadRes.data.path)

        uploadedAvatarUrl = publicUrlData.publicUrl
      } catch (err: any) {
        console.error('Error uploading avatar:', err)
        setLoading(false)
        Alert.alert('Photo upload failed', err?.message || 'Could not process selected photo.')
        return
      }
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        display_name: displayName.trim(),
        avatar_url: uploadedAvatarUrl,
        bio: bio.trim() || null,
        is_private: isPrivate,
      })
      .eq('id', user.user.id)

    setLoading(false)

    if (error) {
      Alert.alert('Update failed', error.message)
    } else {
      onUpdated()
      onClose()
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardContainer}
        >
          <View style={styles.container}>
            <View style={styles.header}>
              <Text style={styles.title}>Edit Profile</Text>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <X size={20} color={colors.gray500} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.formScroll}
              contentContainerStyle={styles.form}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Avatar Photo Picker */}
              <View style={styles.avatarPickerContainer}>
                <TouchableOpacity style={styles.avatarCircle} onPress={handlePickAvatar} activeOpacity={0.8}>
                  {avatarUri ? (
                    <Image source={{ uri: avatarUri }} style={styles.avatarImg} />
                  ) : (
                    <Text style={styles.avatarLetter}>{displayName.charAt(0).toUpperCase() || 'U'}</Text>
                  )}
                  <View style={styles.cameraOverlay}>
                    <Camera size={16} color="#ffffff" />
                  </View>
                </TouchableOpacity>
                <View style={styles.avatarActionRow}>
                  <TouchableOpacity onPress={handlePickAvatar}>
                    <Text style={styles.changeAvatarText}>
                      {avatarUri ? 'Choose Photo' : 'Upload Photo'}
                    </Text>
                  </TouchableOpacity>
                  <Text style={{ color: colors.gray300 }}>•</Text>
                  <TouchableOpacity onPress={handleTakePhoto}>
                    <Text style={styles.changeAvatarText}>Take Photo</Text>
                  </TouchableOpacity>
                  {avatarUri && (
                    <>
                      <Text style={{ color: colors.gray300 }}>•</Text>
                      <TouchableOpacity onPress={handleRemoveAvatar} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        <Trash2 size={12} color="#e11d48" />
                        <Text style={[styles.changeAvatarText, { color: '#e11d48' }]}>Remove</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </View>

              <Text style={styles.label}>Display Name</Text>
              <TextInput
                style={styles.input}
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Your name"
                placeholderTextColor={colors.gray400}
                returnKeyType="next"
              />

              <Text style={styles.label}>Bio</Text>
              <TextInput
                style={[styles.input, styles.bioInput]}
                multiline
                maxLength={160}
                value={bio}
                onChangeText={setBio}
                placeholder="Tell the world about yourself..."
                placeholderTextColor={colors.gray400}
                textAlignVertical="top"
              />
              <Text style={styles.counter}>{bio.length}/160</Text>

              <View style={styles.privacyRow}>
                <View style={styles.privacyInfo}>
                  {isPrivate ? (
                    <Lock size={20} color={colors.brand} />
                  ) : (
                    <Globe size={20} color={colors.gray500} />
                  )}
                  <View>
                    <Text style={styles.privacyTitle}>Private Account</Text>
                    <Text style={styles.privacyDesc}>
                      Only approved followers can see your posts
                    </Text>
                  </View>
                </View>
                <Switch
                  value={isPrivate}
                  onValueChange={setIsPrivate}
                  trackColor={{ false: colors.gray300, true: colors.brand }}
                />
              </View>
            </ScrollView>

            <View style={styles.footer}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.saveBtn, loading && styles.disabledBtn]}
                onPress={handleSave}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.saveText}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  keyboardContainer: { width: '100%' },
  container: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    gap: 16,
    maxHeight: '85%',
  },
  formScroll: { maxHeight: 380 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray100,
  },
  title: { fontSize: 18, fontWeight: '700', color: colors.gray900 },
  closeBtn: { padding: 4 },
  form: { gap: 12 },
  avatarPickerContainer: {
    alignItems: 'center',
    marginVertical: 4,
    gap: 8,
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.brandLight,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  avatarImg: {
    width: 72,
    height: 72,
  },
  avatarLetter: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.brand,
  },
  cameraOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 24,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  changeAvatarText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.brand,
  },
  label: { fontSize: 13, fontWeight: '600', color: colors.gray700 },
  input: {
    borderWidth: 1,
    borderColor: colors.gray300,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.gray900,
  },
  bioInput: { minHeight: 80, textAlignVertical: 'top' },
  counter: { fontSize: 11, color: colors.gray400, textAlign: 'right', marginTop: -8 },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.gray50,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.gray200,
    marginTop: 8,
  },
  privacyInfo: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  privacyTitle: { fontSize: 14, fontWeight: '700', color: colors.gray900 },
  privacyDesc: { fontSize: 11, color: colors.gray500 },
  footer: { flexDirection: 'row', gap: 12, paddingTop: 12 },
  cancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.gray300,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelText: { fontSize: 14, fontWeight: '600', color: colors.gray700 },
  saveBtn: {
    flex: 1,
    backgroundColor: colors.brand,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  disabledBtn: { opacity: 0.6 },
  saveText: { fontSize: 14, fontWeight: '600', color: '#ffffff' },
})
