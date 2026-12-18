'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import AdminVerificationQueue from '@/components/admin/AdminVerificationQueue'

interface TrustVerificationCardProps {
  userId: string | null
  profile: any
  onProfileUpdate: (updater: (prev: any) => any) => void
  onSaved: () => void
}

export function TrustVerificationCard({
  userId,
  profile,
  onProfileUpdate,
  onSaved,
}: TrustVerificationCardProps): React.JSX.Element {
  const supabase = createSupabaseBrowserClient()
  const [verifyTier, setVerifyTier] = useState<'identity' | 'creator' | 'organization'>('identity')
  const [verifyFullName, setVerifyFullName] = useState('')
  const [verifyDomain, setVerifyDomain] = useState('')
  const [verifyNote, setVerifyNote] = useState('')
  const [verifySubmitting, setVerifySubmitting] = useState(false)

  return (
    <>
      <div className="p-3 rounded-xl bg-gray-50 dark:bg-zinc-900/50 border border-gray-100 dark:border-zinc-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <span className="font-semibold text-gray-800 dark:text-gray-100 block text-xs">
              Trust &amp; Verification
            </span>
            <span className="text-[11px] text-gray-400">
              Request Identity, Creator, or Organization verification
            </span>
          </div>
          {profile?.is_verified ? (
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
              Verified ({profile?.verification_tier || 'identity'})
            </span>
          ) : profile?.verification_status === 'pending' ? (
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
              Pending Review
            </span>
          ) : null}
        </div>

        {!profile?.is_verified && profile?.verification_status !== 'pending' && (
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-3 gap-1.5">
              {(['identity', 'creator', 'organization'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setVerifyTier(tier)}
                  className={`py-1.5 rounded-lg text-[11px] font-semibold capitalize border transition-colors ${
                    verifyTier === tier
                      ? 'bg-brand-600 text-white border-brand-600'
                      : 'bg-white dark:bg-zinc-900 text-gray-600 border-gray-200 dark:border-zinc-700'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={verifyFullName}
              onChange={(e) => setVerifyFullName(e.target.value)}
              placeholder="Legal or organization name"
              className="input-field w-full py-1.5 px-3 text-xs"
            />
            <input
              type="text"
              value={verifyDomain}
              onChange={(e) => setVerifyDomain(e.target.value)}
              placeholder="Official website or domain (optional)"
              className="input-field w-full py-1.5 px-3 text-xs"
            />
            <textarea
              value={verifyNote}
              onChange={(e) => setVerifyNote(e.target.value)}
              placeholder="Brief evidence or links supporting your verification request..."
              rows={2}
              className="input-field w-full py-1.5 px-3 text-xs"
            />
            <button
              type="button"
              disabled={verifySubmitting || !verifyFullName.trim() || !verifyNote.trim()}
              onClick={async () => {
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
                  onSaved()
                }
                setVerifySubmitting(false)
              }}
              className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 disabled:opacity-50"
            >
              {verifySubmitting ? 'Submitting...' : 'Submit Verification Request'}
            </button>
          </div>
        )}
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
