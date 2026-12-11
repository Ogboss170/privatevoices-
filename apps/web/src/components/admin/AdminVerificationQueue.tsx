'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { ShieldCheck, Check, X, RefreshCw, Globe, UserCheck } from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'

interface VerificationRequestRow {
  id: string
  user_id: string
  tier: 'identity' | 'creator' | 'organization'
  full_name: string
  website_domain: string | null
  evidence_note: string
  status: 'pending' | 'approved' | 'rejected'
  reviewer_note: string | null
  created_at: string
  profile?: {
    id: string
    username: string
    display_name: string
    avatar_url: string | null
  }
}

export default function AdminVerificationQueue(): React.JSX.Element {
  const supabase = createSupabaseBrowserClient()
  const [requests, setRequests] = useState<VerificationRequestRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadRequests = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase
      .from('verification_requests')
      .select('*, profile:profiles!verification_requests_user_id_fkey(id, username, display_name, avatar_url)')
      .order('created_at', { ascending: false })
      .limit(50)
    setRequests((data as any[]) ?? [])
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    loadRequests()
  }, [loadRequests])

  async function handleReview(id: string, decision: 'approved' | 'rejected') {
    setBusyId(id)
    const { error } = await supabase.rpc('review_verification_request', {
      p_request_id: id,
      p_decision: decision,
    })
    if (!error) {
      setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status: decision } : r)))
    }
    setBusyId(null)
  }

  return (
    <div className="card p-4 space-y-3 border border-emerald-200 dark:border-emerald-900/40">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck size={18} className="text-emerald-600" />
          <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
            Admin Verification Review Queue
          </h3>
        </div>
        <button
          type="button"
          onClick={loadRequests}
          className="text-xs text-gray-500 hover:text-gray-800 flex items-center gap-1"
        >
          <RefreshCw size={12} />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-gray-400">Loading verification requests...</p>
      ) : requests.length === 0 ? (
        <p className="text-xs text-gray-400">No verification requests yet.</p>
      ) : (
        <div className="space-y-2">
          {requests.map((req) => (
            <div
              key={req.id}
              className="p-3 rounded-xl bg-gray-50 dark:bg-zinc-900/60 border border-gray-100 dark:border-zinc-800 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <UserCheck size={14} className="text-brand-600 flex-shrink-0" />
                  <span className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
                    {req.full_name} (@{req.profile?.username || 'user'})
                  </span>
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700">
                    {req.tier}
                  </span>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                    req.status === 'approved'
                      ? 'bg-emerald-100 text-emerald-700'
                      : req.status === 'rejected'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {req.status}
                </span>
              </div>

              {req.website_domain && (
                <div className="flex items-center gap-1 text-[11px] text-gray-500">
                  <Globe size={11} />
                  <span>{req.website_domain}</span>
                </div>
              )}

              <p className="text-xs text-gray-600 dark:text-gray-300">{req.evidence_note}</p>

              {req.status === 'pending' && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() => handleReview(req.id, 'approved')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 flex items-center gap-1 disabled:opacity-50"
                  >
                    <Check size={12} />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() => handleReview(req.id, 'rejected')}
                    className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 flex items-center gap-1 disabled:opacity-50"
                  >
                    <X size={12} />
                    <span>Reject</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
