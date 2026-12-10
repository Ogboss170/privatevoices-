'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Search, PlusSquare, Inbox, Users, User, Bell, Radio, Bookmark, BookOpen, Feather, Sparkles, LogIn, UserPlus } from 'lucide-react'
import RightSidebar from '@/components/layout/RightSidebar'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { useWebTheme } from '@/context/WebThemeContext'
import GuestAuthModal from '@/components/auth/GuestAuthModal'
import { GlobalCallListener } from '@/components/messages/GlobalCallListener'

export default function AppShell({ 
  children, 
  user: initialUser 
}: { 
  children: React.ReactNode
  user?: any 
}): React.JSX.Element {
  const pathname = usePathname()
  const { t } = useWebTheme()
  const [currentUser, setCurrentUser] = useState<any>(initialUser)
  const [unreadNotifications, setUnreadNotifications] = useState(0)
  const [unreadMessages, setUnreadMessages] = useState(0)
  const [guestAuthOpen, setGuestAuthOpen] = useState(false)
  const [guestModalContext, setGuestModalContext] = useState({ title: '', desc: '' })
  const [fytroChatActive, setFytroChatActive] = useState(false)

  useEffect(() => {
    const onActive = (e: Event) => setFytroChatActive(!!(e as CustomEvent).detail?.active)
    window.addEventListener('fytro:chat-active', onActive)
    return () => window.removeEventListener('fytro:chat-active', onActive)
  }, [])
  const hideMobileDock = pathname === '/fytro' && fytroChatActive

  const desktopNavItems = [
    { href: '/feed',          label: t.home,          Icon: Home, protected: false },
    { href: '/explore',       label: t.explore,       Icon: Search, protected: false },
    { href: '/spaces',        label: 'Spaces',        Icon: Radio, protected: false },
    { href: '/fytro',         label: 'Fytro (AI)',    Icon: Sparkles, protected: false },
    { href: '/journal',       label: 'Journal',       Icon: BookOpen, protected: true },
    { href: '/saved',         label: 'Saved',         Icon: Bookmark, protected: true },
    { href: '/create',        label: t.create,        Icon: PlusSquare, protected: true },
    { href: '/inbox',         label: t.inbox,         Icon: Inbox, protected: true },
    { href: '/communities',   label: t.community,     Icon: Users, protected: false },
    { href: '/notifications', label: t.notifications, Icon: Bell, protected: true },
    { href: '/profile',       label: t.profile,       Icon: User, protected: true },
  ]

  const mobileBottomNavItems = [
    { href: '/feed',    label: t.home,    Icon: Home,     protected: false },
    { href: '/explore', label: t.explore, Icon: Search,   protected: false },
    { href: '/fytro',   label: 'Fytro',   Icon: Sparkles, protected: false },
    { href: '/inbox',   label: t.inbox,   Icon: Inbox,    protected: true },
    { href: '/profile', label: t.profile, Icon: User,     protected: true },
  ]

  useEffect(() => {
    const supabase = createSupabaseBrowserClient()

    async function fetchCounts() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        setCurrentUser(user)
        if (!user) return

        // 1. Unread notifications
        const { count: notifCount } = await supabase
          .from('notifications')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('is_read', false)

        setUnreadNotifications(notifCount || 0)

        // 2. Unread whispers
        const { count: whisperCount } = await supabase
          .from('whispers')
          .select('*', { count: 'exact', head: true })
          .eq('recipient_id', user.id)
          .eq('is_read', false)

        // 3. Unread direct messages
        const { data: userConvs } = await supabase
          .from('conversations')
          .select('id')
          .or(`user_a_id.eq.${user.id},user_b_id.eq.${user.id}`)

        let dmCount = 0
        if (userConvs && userConvs.length > 0) {
          const convIds = userConvs.map((c: any) => c.id)
          const { count: unreadDmCount } = await supabase
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .in('conversation_id', convIds)
            .eq('is_read', false)
            .neq('sender_id', user.id)

          dmCount = unreadDmCount || 0
        }

        setUnreadMessages((whisperCount || 0) + dmCount)
      } catch (err) {
        console.error('Error fetching shell counts:', err)
      }
    }

    fetchCounts()

    const channel = supabase
      .channel('appshell:live_counts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => {
        fetchCounts()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
        fetchCounts()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'whispers' }, () => {
        fetchCounts()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [pathname])

  const isCreatePage = pathname === '/create' || pathname.startsWith('/create/')
  if (isCreatePage) {
    return <div className="min-h-screen bg-white text-gray-900">{children}</div>
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-950 flex justify-center text-gray-900 dark:text-gray-100 transition-colors">
      <div className="flex w-full max-w-7xl">
        {/* ── Sidebar (desktop navigation) ── */}
        <aside className="hidden md:flex flex-col w-64 xl:w-72 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-r border-gray-100 dark:border-slate-800 px-4 py-4 sticky top-0 h-screen z-10 flex-shrink-0">
          {/* Logo: Private Voices Brandmark */}
          <div className="px-3 mb-4">
            <Link href="/feed" className="flex items-center gap-3 group w-fit">
              <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 2C6.48 2 2 6.48 2 12C2 14.05 2.61 15.96 3.65 17.56L2 22L6.44 20.35C8.04 21.39 9.95 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2Z" fill="white" />
                </svg>
              </div>
              <span className="font-extrabold text-lg text-gray-900 dark:text-white tracking-tight">
                Private Voices
              </span>
            </Link>
          </div>

          {/* Nav links */}
          <nav className="flex-1 space-y-1">
            {desktopNavItems.map(({ href, label, Icon, protected: isProtected }) => {
              const isActive = pathname === href || pathname.startsWith(href + '/')
              const badgeCount =
                href === '/notifications' ? unreadNotifications : href === '/inbox' ? unreadMessages : 0

              if (!currentUser && isProtected) {
                return (
                  <button
                    key={href}
                    onClick={() => {
                      setGuestModalContext({
                        title: `Sign in to access ${label}`,
                        desc: `Create an account or sign in to view your ${label.toLowerCase()} on Private Voices.`,
                      })
                      setGuestAuthOpen(true)
                    }}
                    className="w-full flex items-center justify-between px-4 py-3 rounded-full text-[15px] font-semibold transition-all text-gray-500 hover:bg-gray-100/70 dark:hover:bg-slate-800/60 hover:text-gray-900 dark:hover:text-white"
                  >
                    <div className="flex items-center gap-4">
                      <Icon size={22} strokeWidth={2} className="opacity-60" />
                      <span>{label}</span>
                    </div>
                  </button>
                )
              }

              if (href === '/fytro') {
                return (
                  <Link
                    key={href}
                    href="/fytro"
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-full text-[15px] font-semibold transition-all group ${
                      isActive
                        ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-bold ring-1 ring-purple-300/40'
                        : 'text-gray-700 dark:text-gray-300 hover:bg-purple-50/70 dark:hover:bg-purple-950/30 hover:text-purple-700 dark:hover:text-purple-300'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/images/fytro-emblem.jpg"
                        alt="Fytro"
                        className="w-6 h-6 rounded-full object-cover transition-transform group-hover:scale-110 shadow-xs"
                      />
                      <span>{label}</span>
                    </div>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300">
                      AI
                    </span>
                  </Link>
                )
              }

              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center justify-between px-4 py-3 rounded-full text-[15px] font-semibold transition-all group ${
                    isActive
                      ? 'bg-gray-100 dark:bg-slate-800 text-gray-950 dark:text-white font-bold'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100/70 dark:hover:bg-slate-800/60 hover:text-gray-950 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <Icon size={22} strokeWidth={isActive ? 2.6 : 2} className="transition-transform group-hover:scale-110" />
                    <span>{label}</span>
                  </div>

                  {badgeCount > 0 && (
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-bold transition-transform ${
                        isActive
                          ? 'bg-brand-600 text-white'
                          : 'bg-brand-600 text-white shadow-xs'
                      }`}
                    >
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </Link>
              )
            })}
          </nav>

          {/* Quick Action / Guest Auth Section in Desktop Sidebar */}
          <div className="pt-3 border-t border-gray-100 dark:border-slate-800 space-y-2">
            {currentUser ? (
              <Link
                href="/create"
                className="w-full py-3.5 bg-gray-900 hover:bg-black dark:bg-white dark:hover:bg-gray-100 text-white dark:text-gray-950 font-bold rounded-full shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 text-sm"
              >
                <Feather size={18} strokeWidth={2.4} />
                <span>Post</span>
              </Link>
            ) : (
              <div className="space-y-2">
                <Link
                  href="/register"
                  className="w-full py-3 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-full shadow-md flex items-center justify-center gap-2 text-sm transition-all"
                >
                  <UserPlus size={16} />
                  <span>Create Account</span>
                </Link>
                <Link
                  href="/login"
                  className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-gray-900 dark:text-white font-semibold rounded-full flex items-center justify-center gap-2 text-sm transition-all"
                >
                  <LogIn size={16} />
                  <span>Log In</span>
                </Link>
              </div>
            )}
          </div>
        </aside>

        {/* ── Main Feed Content ── */}
        <div
          className={`flex-1 min-w-0 min-h-screen ${
            pathname === '/fytro' || pathname === '/inbox'
              ? 'bg-[#05030f]'
              : 'border-r border-gray-200/60 dark:border-slate-800/60 bg-white/40 dark:bg-slate-900/40'
          }`}
        >
          <main
            className={
              pathname === '/fytro' || pathname === '/inbox'
                ? 'w-full'
                : 'max-w-2xl w-full mx-auto px-4 py-4 md:py-6 pb-24 md:pb-6'
            }
          >
            {children}
          </main>
        </div>

        {/* ── Right Sidebar (desktop widgets, hidden on dedicated Fytro AI workspace) ── */}
        {pathname !== '/fytro' && <RightSidebar />}
      </div>

      {/* ── Guest Sticky Floating Banner (TikTok/X style) ── */}
      {!currentUser && (
        <div className="fixed bottom-14 md:bottom-0 inset-x-0 bg-brand-600 text-white py-3 px-4 shadow-xl z-30 flex flex-col sm:flex-row items-center justify-between gap-3 animate-slide-up border-t border-brand-500">
          <div className="text-center sm:text-left">
            <p className="text-sm font-bold">Don&apos;t miss what&apos;s happening</p>
            <p className="text-xs text-brand-100">People on Private Voices are the first to know. Join now to like, comment, and connect.</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/login"
              className="px-4 py-1.5 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-all"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className="px-4 py-1.5 rounded-full text-xs font-bold bg-white text-brand-700 hover:bg-brand-50 shadow-sm transition-all"
            >
              Sign up
            </Link>
          </div>
        </div>
      )}

      {/* Guest Modal */}
      <GuestAuthModal
        isOpen={guestAuthOpen}
        onClose={() => setGuestAuthOpen(false)}
        actionTitle={guestModalContext.title}
        actionDescription={guestModalContext.desc}
      />

        {/* ── Bottom tab bar (mobile view: fixed icon dock) ── */}
      {!hideMobileDock && (
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-gray-100 dark:border-slate-800 flex items-center justify-around px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] z-20 transition-colors shadow-lg"
      >
        {mobileBottomNavItems.map(({ href, label, Icon, protected: isProtected }) => {
          const isActive = pathname === href || pathname.startsWith(href + '/')
          const badgeCount =
            href === '/notifications' ? unreadNotifications : href === '/inbox' ? unreadMessages : 0

          if (!currentUser && isProtected) {
            return (
              <button
                key={href}
                onClick={() => {
                  setGuestModalContext({
                    title: `Sign in to access ${label}`,
                    desc: `Create an account or sign in to view your ${label.toLowerCase()} on Private Voices.`,
                  })
                  setGuestAuthOpen(true)
                }}
                aria-label={label}
                className="p-2.5 rounded-full text-gray-400 active:scale-90"
              >
                <Icon size={24} strokeWidth={2} />
              </button>
            )
          }

          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              className={`p-2.5 rounded-full transition-transform active:scale-90 relative ${
                isActive ? 'text-gray-950 dark:text-white' : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
              }`}
            >
              <div className="relative">
                {href === '/fytro' ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src="/images/fytro-emblem.jpg"
                    alt="Fytro"
                    className={`w-6 h-6 rounded-full object-cover ${
                      isActive ? 'ring-2 ring-purple-600' : ''
                    }`}
                  />
                ) : (
                  <Icon size={24} strokeWidth={isActive ? 2.6 : 2} />
                )}
                {badgeCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 bg-brand-600 rounded-full ring-2 ring-white dark:ring-slate-900" />
                )}
              </div>
            </Link>
          )
        })}
      </nav>
      )}
      {currentUser?.id && <GlobalCallListener currentUserId={currentUser.id} />}
    </div>
  )
}
