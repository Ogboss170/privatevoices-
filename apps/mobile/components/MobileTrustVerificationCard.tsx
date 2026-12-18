import React from 'react'
import { View, Text } from 'react-native'
import { colors } from '../constants/colors'
import { PlatformBadge } from './PlatformBadge'

interface MobileTrustVerificationCardProps {
  userId?: string | null
  profile: any
  onProfileUpdate?: (updater: (prev: any) => any) => void
  styles: any
}

export function MobileTrustVerificationCard({
  profile,
  styles,
}: MobileTrustVerificationCardProps) {
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 6, borderTopWidth: 1, borderTopColor: colors.gray100 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
          <Text style={styles.rowLabel}>Verified Badge</Text>
          {profile?.is_verified && <PlatformBadge badgeId="verified" size={14} />}
        </View>
        {profile?.is_verified ? (
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#0284c7' }}>Verified</Text>
        ) : (
          <Text style={{ fontSize: 11, fontWeight: '600', color: colors.gray500 }}>Invite-Only</Text>
        )}
      </View>
      <Text style={styles.rowSubLabel}>
        {profile?.is_verified
          ? 'Your public profile, public posts, and /w/ Whisper link display the Verified checkmark.'
          : 'Verification is admin-granted at launch to official accounts, creators, and profiles at risk of impersonation.'}
      </Text>
    </View>
  )
}
