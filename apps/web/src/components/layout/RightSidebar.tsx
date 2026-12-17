'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Search, ArrowRight, ShieldCheck, Radio, Award } from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import PeopleYouMayKnow from '@/components/social/PeopleYouMayKnow'

export default function RightSidebar(): React.JSX.Element {
  const router = useRouter()
  const supabase = createSupabaseBrowserClient()
  const [searchQuery, setSearchQuery] = useState('')
  const [trendingCommunities, setTrendingCommunities] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchSidebarData() {
      const { data } = await supabase
        .from('communities')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(4)

      if (data) {
        setTrendingCommunities(data)
      }
      setLoading(false)
    }
    fetchSidebarData()
  }, [supabase])

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault()
    const q = searchQuery.trim()
    router.push(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore')
  }

  return (
    <aside className="hidden lg:flex flex-col w-80 sticky top-0 h-screen py-5 px-4 space-y-4 overflow-y-auto no-scrollbar flex-shrink-0">
      {/* Search Input Widget */}
      <form onSubmit={handleSearchSubmit} className="relative group">
        <Search
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 group-focus-within:text-brand-500 transition-colors"
          size={15}
        />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search Private Voices..."
          className="w-full bg-white/85 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.08] focus:bg-white dark:focus:bg-[#14141f] text-xs font-medium text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 rounded-2xl pl-9 pr-4 py-2.5 transition-all outline-none border border-gray-200/75 dark:border-white/[0.08] focus:border-brand-500 dark:focus:border-brand-400 focus:ring-4 focus:ring-brand-500/15 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        />
      </form>

      {/* People You May Know Widget */}
      <PeopleYouMayKnow variant="sidebar" />

      {/* Featured Communities & Spaces Widget */}
      <div className="card p-4 space-y-3 bg-gradient-to-b from-white/95 to-brand-50/40 dark:from-[#12121c]/95 dark:to-brand-950/20">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-gray-900 dark:text-gray-100 font-bold text-xs">
            <span className="w-6 h-6 rounded-lg bg-brand-500/15 dark:bg-brand-400/15 text-brand-600 dark:text-brand-300 flex items-center justify-center">
              <Radio size={13} />
            </span>
            <span>Communities &amp; Spaces</span>
          </div>
          <Link
            href="/communities"
            className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 flex items-center gap-0.5 transition-colors"
          >
            <span>Explore</span>
            <ArrowRight size={12} />
          </Link>
        </div>

        {loading ? (
          <div className="space-y-2 py-1">
            <div className="h-11 bg-gray-100 dark:bg-white/[0.05] rounded-xl animate-pulse" />
            <div className="h-11 bg-gray-100 dark:bg-white/[0.05] rounded-xl animate-pulse" />
          </div>
        ) : trendingCommunities.length > 0 ? (
          <div className="space-y-1">
            {trendingCommunities.map((community) => (
              <Link
                key={community.id}
                href={`/community/${community.slug}`}
                className="flex items-center justify-between p-2 rounded-xl hover:bg-gray-900/[0.04] dark:hover:bg-white/[0.06] transition-colors group"
              >
                <div className="flex items-center gap-2.5 min-w-0 pr-2">
                  <div className="w-8 h-8 rounded-xl bg-brand-500/10 dark:bg-brand-400/15 text-brand-700 dark:text-brand-300 font-bold text-xs flex items-center justify-center shrink-0">
                    {(community.name || 'C').charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-semibold text-gray-900 dark:text-gray-100 truncate group-hover:text-brand-600 dark:group-hover:text-brand-300 transition-colors">
                      {community.name}
                    </h4>
                    <p className="text-[11px] text-gray-400 dark:text-gray-500 truncate">
                      {community.category || `c/${community.slug}`}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-semibold bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 px-2.5 py-1 rounded-full group-hover:bg-brand-600 group-hover:text-white transition-colors shrink-0">
                  View
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-gray-500 dark:text-gray-400 py-1">
            Discover topic spaces to connect openly or with your Mask.
          </p>
        )}
      </div>

      {/* Creator & Community Programs Spotlight */}
      <Link
        href="/programs"
        className="card p-3.5 flex items-center justify-between group hover:border-brand-400/50 dark:hover:border-brand-500/40"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Award size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-gray-900 dark:text-gray-100 group-hover:text-brand-600 dark:group-hover:text-brand-300 transition-colors">
              Creator &amp; Community Programs
            </p>
            <p className="text-[11px] text-gray-400 dark:text-gray-500 truncate">
              Partner badges &amp; community builder grants
            </p>
          </div>
        </div>
        <ArrowRight size={14} className="text-gray-400 group-hover:text-brand-500 group-hover:translate-x-0.5 transition-all shrink-0" />
      </Link>

      {/* Privacy Guarantee Card */}
      <div className="card p-4 space-y-2">
        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold text-xs">
          <span className="w-6 h-6 rounded-lg bg-emerald-500/15 flex items-center justify-center">
            <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
          </span>
          <span>Privacy by Architecture</span>
        </div>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
          Decoupled Masked tokens, shielded Anonymous Whispers, and isolated Fytro Memory Vault controls.
        </p>
      </div>

      {/* Desktop Footer Links */}
      <footer className="pt-1 px-1 text-[11px] text-gray-400 dark:text-gray-500 space-y-1.5">
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <Link href="/settings" className="hover:text-gray-600 dark:hover:text-gray-300 transition-colors">Settings</Link>
          <Link href="/privacy" className="hover:text-gray-600 dark:hover:text-gray-300 transition-colors">Privacy</Link>
          <Link href="/terms" className="hover:text-gray-600 dark:hover:text-gray-300 transition-colors">Terms</Link>
          <Link href="/feedback" className="hover:text-gray-600 dark:hover:text-gray-300 transition-colors">Feedback</Link>
          <Link href="/invite" className="hover:text-gray-600 dark:hover:text-gray-300 transition-colors">Invite</Link>
        </div>
        <p className="text-[10px] text-gray-400/80 dark:text-gray-600">&copy; {new Date().getFullYear()} Private Voices</p>
      </footer>
    </aside>
  )
}
