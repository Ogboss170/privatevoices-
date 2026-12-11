'use client'

import React, { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { ArrowLeft, Award, CheckCircle2, Clock, Sparkles, Check, X } from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'

interface CreatorProgram {
  id: string
  slug: string
  title: string
  description: string
  benefits: string[]
  min_posts: number
  min_followers: number
}

interface ProgramApplication {
  id: string
  program_id: string
  user_id: string
  pitch: string
  portfolio_url: string | null
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
  profile?: {
    username: string
    display_name: string
  }
  program?: {
    title: string
  }
}

export default function ProgramsPage(): React.JSX.Element {
  const supabase = createSupabaseBrowserClient()
  const [userId, setUserId] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [programs, setPrograms] = useState<CreatorProgram[]>([])
  const [applications, setApplications] = useState<ProgramApplication[]>([])
  const [adminQueue, setAdminQueue] = useState<ProgramApplication[]>([])
  const [loading, setLoading] = useState(true)

  const [selectedProgram, setSelectedProgram] = useState<CreatorProgram | null>(null)
  const [pitch, setPitch] = useState('')
  const [portfolioUrl, setPortfolioUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    const { data: userRes } = await supabase.auth.getUser()
    const uid = userRes.user?.id || null
    setUserId(uid)

    const { data: progData } = await supabase
      .from('creator_programs')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: true })
    setPrograms((progData as CreatorProgram[]) ?? [])

    if (uid) {
      const [{ data: prof }, { data: myApps }] = await Promise.all([
        supabase.from('profiles').select('is_admin').eq('id', uid).maybeSingle(),
        supabase.from('program_applications').select('*').eq('user_id', uid),
      ])
      const adminFlag = Boolean(prof?.is_admin)
      setIsAdmin(adminFlag)
      setApplications((myApps as ProgramApplication[]) ?? [])

      if (adminFlag) {
        const { data: allApps } = await supabase
          .from('program_applications')
          .select('*, profile:profiles!program_applications_user_id_fkey(username, display_name), program:creator_programs(title)')
          .order('created_at', { ascending: false })
          .limit(40)
        setAdminQueue((allApps as any[]) ?? [])
      }
    }
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleApply(e: React.FormEvent) {
    e.preventDefault()
    if (!userId || !selectedProgram || !pitch.trim()) return
    setSubmitting(true)
    setNotice(null)
    const { error } = await supabase.from('program_applications').insert({
      program_id: selectedProgram.id,
      user_id: userId,
      pitch: pitch.trim(),
      portfolio_url: portfolioUrl.trim() || null,
    })
    if (error) {
      setNotice(error.message)
    } else {
      setNotice(`Application submitted for ${selectedProgram.title}.`)
      setSelectedProgram(null)
      setPitch('')
      setPortfolioUrl('')
      await loadData()
    }
    setSubmitting(false)
  }

  async function handleAdminReview(appId: string, decision: 'approved' | 'rejected') {
    const { error } = await supabase.rpc('review_program_application', {
      p_application_id: appId,
      p_decision: decision,
    })
    if (!error) {
      setAdminQueue((prev) => prev.map((a) => (a.id === appId ? { ...a, status: decision } : a)))
    }
  }

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/settings" className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-zinc-800">
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Award size={20} className="text-brand-600" />
              <span>Creator &amp; Community Programs</span>
            </h1>
            <p className="text-xs text-gray-500">
              Partner programs, community builder support, and Campus Voice Lead applications.
            </p>
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-brand-50 text-brand-800 text-xs font-medium border border-brand-200">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="card p-6 text-sm text-gray-500">Loading programs...</div>
      ) : (
        <div className="space-y-4">
          {programs.map((prog) => {
            const existingApp = applications.find((a) => a.program_id === prog.id)
            return (
              <div key={prog.id} className="card p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                      <Sparkles size={16} className="text-brand-600" />
                      <span>{prog.title}</span>
                    </h2>
                    <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">{prog.description}</p>
                  </div>
                  {existingApp ? (
                    <span
                      className={`text-[11px] font-bold uppercase px-2.5 py-1 rounded-full flex items-center gap-1 flex-shrink-0 ${
                        existingApp.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-700'
                          : existingApp.status === 'rejected'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {existingApp.status === 'approved' ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                      <span>{existingApp.status}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedProgram(prog)}
                      className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 flex-shrink-0"
                    >
                      Apply
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {prog.benefits.map((b) => (
                    <span
                      key={b}
                      className="text-[11px] px-2.5 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 font-medium"
                    >
                      {b}
                    </span>
                  ))}
                </div>

                <p className="text-[11px] text-gray-400">
                  Suggested minimum: {prog.min_posts} posts • {prog.min_followers} followers
                </p>
              </div>
            )
          })}
        </div>
      )}

      {selectedProgram && (
        <form onSubmit={handleApply} className="card p-5 space-y-3 border border-brand-200">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
              Apply for {selectedProgram.title}
            </h3>
            <button
              type="button"
              onClick={() => setSelectedProgram(null)}
              className="text-xs text-gray-400 hover:text-gray-700"
            >
              Cancel
            </button>
          </div>
          <textarea
            required
            rows={3}
            value={pitch}
            onChange={(e) => setPitch(e.target.value)}
            placeholder="Tell us about the voices, communities, or conversations you want to grow..."
            className="input-field w-full p-3 text-xs"
          />
          <input
            type="url"
            value={portfolioUrl}
            onChange={(e) => setPortfolioUrl(e.target.value)}
            placeholder="Portfolio, community link, or sample post URL (optional)"
            className="input-field w-full px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={submitting || !pitch.trim()}
            className="px-4 py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Application'}
          </button>
        </form>
      )}

      {isAdmin && adminQueue.length > 0 && (
        <div className="card p-5 space-y-3 border border-emerald-200">
          <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
            Admin Program Applications Queue
          </h3>
          <div className="space-y-2">
            {adminQueue.map((app) => (
              <div key={app.id} className="p-3 rounded-xl bg-gray-50 dark:bg-zinc-900/50 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-900 dark:text-gray-100">
                    @{app.profile?.username || 'user'} — {app.program?.title || 'Program'}
                  </span>
                  <span className="text-[10px] font-bold uppercase text-gray-500">{app.status}</span>
                </div>
                <p className="text-xs text-gray-600 dark:text-gray-300">{app.pitch}</p>
                {app.status === 'pending' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleAdminReview(app.id, 'approved')}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Check size={12} /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdminReview(app.id, 'rejected')}
                      className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 text-xs font-semibold flex items-center gap-1"
                    >
                      <X size={12} /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
