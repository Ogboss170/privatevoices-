import React, { useState } from 'react'
import { View, Text, TouchableOpacity, TextInput, Alert } from 'react-native'
import { supabase } from '../lib/supabase'
import { colors } from '../constants/colors'

interface MobileTrustVerificationCardProps {
  userId: string | null
  profile: any
  onProfileUpdate: (updater: (prev: any) => any) => void
  styles: any
}

export function MobileTrustVerificationCard({
  userId,
  profile,
  onProfileUpdate,
  styles,
}: MobileTrustVerificationCardProps) {
  const [verifyTier, setVerifyTier] = useState<'identity' | 'creator' | 'organization'>('identity')
  const [verifyFullName, setVerifyFullName] = useState('')
  const [verifyDomain, setVerifyDomain] = useState('')
  const [verifyNote, setVerifyNote] = useState('')
  const [verifySubmitting, setVerifySubmitting] = useState(false)

  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 8, borderTopWidth: 1, borderTopColor: colors.gray100 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowLabel}>Trust &amp; Verification</Text>
          <Text style={styles.rowSubLabel}>Request Identity, Creator, or Organization badge</Text>
        </View>
        {profile?.is_verified ? (
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#059669' }}>
            Verified ({profile?.verification_tier || 'identity'})
          </Text>
        ) : profile?.verification_status === 'pending' ? (
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#d97706' }}>Pending Review</Text>
        ) : null}
      </View>

      {!profile?.is_verified && profile?.verification_status !== 'pending' && (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(['identity', 'creator', 'organization'] as const).map((tier) => (
              <TouchableOpacity
                key={tier}
                onPress={() => setVerifyTier(tier)}
                style={[styles.optionBtn, verifyTier === tier && styles.optionBtnActive]}
              >
                <Text style={[styles.optionText, verifyTier === tier && styles.optionTextActive]}>
                  {tier.charAt(0).toUpperCase() + tier.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            value={verifyFullName}
            onChangeText={setVerifyFullName}
            placeholder="Legal or organization name"
            placeholderTextColor={colors.gray400}
            style={{
              borderWidth: 1,
              borderColor: colors.gray200,
              borderRadius: 10,
              paddingHorizontal: 10,
              paddingVertical: 8,
              fontSize: 13,
              color: colors.gray900,
            }}
          />
          <TextInput
            value={verifyDomain}
            onChangeText={setVerifyDomain}
            placeholder="Official website or domain (optional)"
            placeholderTextColor={colors.gray400}
            style={{
              borderWidth: 1,
              borderColor: colors.gray200,
              borderRadius: 10,
              paddingHorizontal: 10,
              paddingVertical: 8,
              fontSize: 13,
              color: colors.gray900,
            }}
          />
          <TextInput
            value={verifyNote}
            onChangeText={setVerifyNote}
            placeholder="Evidence or links supporting your request"
            placeholderTextColor={colors.gray400}
            multiline
            style={{
              borderWidth: 1,
              borderColor: colors.gray200,
              borderRadius: 10,
              paddingHorizontal: 10,
              paddingVertical: 8,
              fontSize: 13,
              color: colors.gray900,
              minHeight: 54,
            }}
          />
          <TouchableOpacity
            disabled={verifySubmitting || !verifyFullName.trim() || !verifyNote.trim()}
            onPress={async () => {
              if (!userId) return
              setVerifySubmitting(true)
              const { error } = await supabase.from('verification_requests').insert({
                user_id: userId,
                tier: verifyTier,
                full_name: verifyFullName.trim(),
                website_domain: verifyDomain.trim() || null,
                evidence_note: verifyNote.trim(),
              })
              if (!error) {
                await supabase
                  .from('profiles')
                  .update({ verification_status: 'pending' })
                  .eq('id', userId)
                onProfileUpdate((prev: any) => ({ ...prev, verification_status: 'pending' }))
                setVerifyFullName('')
                setVerifyDomain('')
                setVerifyNote('')
                Alert.alert('Submitted', 'Your verification request is now pending review.')
              } else {
                Alert.alert('Error', error.message)
              }
              setVerifySubmitting(false)
            }}
            style={{
              backgroundColor: colors.brand,
              borderRadius: 10,
              paddingVertical: 10,
              alignItems: 'center',
              opacity: verifySubmitting || !verifyFullName.trim() || !verifyNote.trim() ? 0.5 : 1,
            }}
          >
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
              {verifySubmitting ? 'Submitting...' : 'Submit Verification Request'}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  )
}
