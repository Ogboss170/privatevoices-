'use client'

import React from 'react'
import Link from 'next/link'
import AdminVerificationQueue from '@/components/admin/AdminVerificationQueue'
import { PlatformBadge } from '@/components/common/PlatformBadge'

interface TrustVerificationCardProps {
  userId?: string | null
  profile: any
  onProfileUpdate?: (updater: (prev: any) => any) => void
  onSaved?: () => void
}

export function TrustVerificationCard({
  profile,
}: TrustVerificationCardProps): React.JSX.Element {
  return (
    <>
      <div className="p-3 rounded-xl bg-gray-50 dark:bg-zinc-900/50 border border-gray-100 dark:border-zinc-800 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-gray-800 dark:text-gray-100 text-xs">
              Verified Badge
            </span>
            {profile?.is_verified && <PlatformBadge badgeId="verified" size={14} />}
          </div>
          {profile?.is_verified ? (
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
              Verified
            </span>
          ) : (
            <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-gray-200/80 text-gray-600 dark:bg-zinc-800 dark:text-gray-400">
              Invite-Only
            </span>
          )}
        </div>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
          {profile?.is_verified
            ? 'Your public profile, public posts, and /w/ Whisper link display the Verified checkmark.'
            : 'Verification is admin-granted at launch to official accounts, creators, and profiles at risk of impersonation.'}
        </p>
      </div>

      {profile?.is_admin && <AdminVerificationQueue />}

      <div className="flex items-center justify-between p-2 border-t border-gray-100 dark:border-zinc-800 pt-3">
        <div>
          <span className="font-semibold text-gray-800 dark:text-gray-100 block text-xs">
            Creator &amp; Community Programs
          </span>
          <span className="text-[11px] text-gray-400">
            Apply for Creator Partner, Community Builder, or Campus Voice Lead
          </span>
        </div>
        <Link
          href="/programs"
          className="px-3 py-1.5 rounded-lg bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 text-xs font-semibold hover:bg-purple-100"
        >
          Explore Programs
        </Link>
      </div>
    </>
  )
}
