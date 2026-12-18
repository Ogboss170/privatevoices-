'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Home,
  Search,
  PlusSquare,
  Inbox,
  Users,
  User,
  Bell,
  Radio,
  Feather,
  Sparkles,
  LogIn,
  UserPlus,
  X,
} from 'lucide-react'
import RightSidebar from '@/components/layout/RightSidebar'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { useWebTheme } from '@/context/WebThemeContext'
import GuestAuthModal from '@/components/auth/GuestAuthModal'
import { GlobalCallListener } from '@/components/messages/GlobalCallListener'

export default function AppShell({
  children,
  user: initialUser,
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
  const [inboxChatActive, setInboxChatActive] = useState(false)
  const [scrollChromeHidden, setScrollChromeHidden] = useState(false)
  const [guestBannerDismissed, setGuestBannerDismissed] = useState(false)

  useEffect(() => {
    setScrollChromeHidden(false)
    const isScrollChromeRoute = pathname === '/feed' || pathname === '/explore'
    if (!isScrollChromeRoute) {
      window.dispatchEvent(new CustomEvent('pv:scroll-chrome', { detail: { hidden: false } }))
      return
    }

    let lastY = window.scrollY || 0
    let currentHidden = false
    const onScroll = () => {
      const y = window.scrollY || 0
      let nextHidden = currentHidden
      if (y <= 24) {
        nextHidden = false
      } else if (y - lastY > 14) {
        nextHidden = true
      } else if (lastY - y > 10) {
        nextHidden = false
      }
      lastY = y
      if (nextHidden !== currentHidden) {
        currentHidden = nextHidden
        setScrollChromeHidden(nextHidden)
        window.dispatchEvent(new CustomEvent('pv:scroll-chrome', { detail: { hidden: nextHidden } }))
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.dispatchEvent(new CustomEvent('pv:scroll-chrome', { detail: { hidden: false } }))
    }
  }, [pathname])

  useEffect(() => {
    try {
      if (sessionStorage.getItem('pv_guest_banner_dismissed') === '1') {
        setGuestBannerDismissed(true)
      }
    } catch {
      // ignore storage errors
    }
  }, [])

  const dismissGuestBanner = () => {
    setGuestBannerDismissed(true)
    try {
      sessionStorage.setItem('pv_guest_banner_dismissed', '1')
    } catch {
      // ignore storage errors
    }
  }

  useEffect(() => {
    const onFytroActive = (e: Event) => setFytroChatActive(!!(e as CustomEvent).detail?.active)
    const onInboxActive = (e: Event) => setInboxChatActive(!!(e as CustomEvent).detail?.active)
    window.addEventListener('fytro:chat-active', onFytroActive)
    window.addEventListener('inbox:chat-active', onInboxActive)
    return () => {
      window.removeEventListener('fytro:chat-active', onFytroActive)
      window.removeEventListener('inbox:chat-active', onInboxActive)
    }
  }, [])
  const hideMobileDock =
    (pathname === '/fytro' && fytroChatActive) ||
    (pathname === '/inbox' && inboxChatActive)

  const desktopNavItems = [
    { href: '/feed', label: t.home, Icon: Home, protected: false },
    { href: '/explore', label: t.explore, Icon: Search, protected: false },
    { href: '/fytro', label: 'Fytro', Icon: Sparkles, protected: false },
    { href: '/inbox', label: t.inbox, Icon: Inbox, protected: true },
    { href: '/create', label: t.create, Icon: PlusSquare, protected: true },
    { href: '/notifications', label: t.notifications, Icon: Bell, protected: true },
    { href: '/profile', label: 'You', Icon: User, protected: true },
  ]

  const mobileBottomNavItems = [
    { href: '/feed', label: t.home, Icon: Home, protected: false },
    { href: '/explore', label: t.explore, Icon: Search, protected: false },
    { href: '/fytro', label: 'Fytro', Icon: Sparkles, protected: false },
    { href: '/inbox', label: t.inbox, Icon: Inbox, protected: true },
    { href: '/profile', label: 'You', Icon: User, protected: true },
  ]

  useEffect(() => {
    const supabase = createSupabaseBrowserClient()

    async function fetchCounts() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        setCurrentUser(user)
        if (!user) return

        const { count: notifCount } = await supabase
          .from('notifications')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('is_read', false)

        setUnreadNotifications(notifCount || 0)

        const { count: whisperCount } = await supabase
          .from('whispers')
          .select('*', { count: 'exact', head: true })
          .eq('recipient_id', user.id)
          .eq('is_read', false)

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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, fetchCounts)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, fetchCounts)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'whispers' }, fetchCounts)
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [pathname])

  const isFullScreenRoute =
    pathname === '/create' ||
    pathname.startsWith('/create/') ||
    pathname === '/reels' ||
    pathname.startsWith('/reels/')
  if (isFullScreenRoute) {
    return (
      <div className="min-h-screen bg-[#f8f8fb] dark:bg-[#09090f] text-gray-900 dark:text-gray-100 transition-colors">
        {children}
      </div>
    )
  }

  const isImmersiveSanctuary =
    pathname === '/fytro' ||
    pathname.startsWith('/fytro/') ||
    pathname === '/inbox' ||
    pathname.startsWith('/inbox/')

  return (
    <div
      className={`min-h-screen flex justify-center transition-colors duration-300 relative ${
        isImmersiveSanctuary
          ? 'dark bg-[#05030f] text-gray-100'
          : 'bg-[#f8f8fb] dark:bg-[#09090f] text-gray-900 dark:text-gray-100'
      }`}
    >
      {/* Subtle ambient top brand wash for cohesive depth */}
      {!isImmersiveSanctuary && (
        <div className="pointer-events-none fixed inset-x-0 top-0 h-64 bg-gradient-to-b from-brand-500/[0.04] dark:from-brand-500/[0.07] to-transparent z-0" />
      )}

      <div className="flex w-full max-w-7xl relative z-10">
        {/* ── Sidebar (desktop navigation) ── */}
        <aside
          className={`hidden md:flex flex-col w-64 xl:w-[272px] backdrop-blur-xl border-r px-4 py-5 sticky top-0 h-screen z-20 flex-shrink-0 transition-colors duration-300 ${
            isImmersiveSanctuary
              ? 'bg-[#080614]/85 border-white/[0.07]'
              : 'bg-white/80 dark:bg-[#0d0d15]/85 border-gray-200/65 dark:border-white/[0.07]'
          }`}
        >
          {/* Logo: Private Voices Brandmark */}
          <div className="px-3 mb-5">
            <Link href="/feed" className="flex items-center gap-3 group w-fit">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center text-white shadow-[0_4px_14px_-2px_rgba(124,58,237,0.45)] ring-1 ring-white/20 group-hover:scale-105 transition-transform duration-200">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M12 2C6.48 2 2 6.48 2 12C2 14.05 2.61 15.96 3.65 17.56L2 22L6.44 20.35C8.04 21.39 9.95 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2Z"
                    fill="white"
                  />
                </svg>
              </div>
              <div className="flex flex-col">
                <span className="font-extrabold text-[17px] leading-tight text-gray-900 dark:text-white tracking-tight">
                  Private Voices
                </span>
                <span className="text-[10px] font-medium text-gray-400 dark:text-gray-500 tracking-wide">
                  Think freely.
                </span>
              </div>
            </Link>
          </div>

          {/* Nav links */}
          <nav className="flex-1 space-y-1 overflow-y-auto no-scrollbar pr-0.5">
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
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-[14.5px] font-medium transition-all text-gray-500 dark:text-gray-400 hover:bg-gray-100/80 dark:hover:bg-white/[0.06] hover:text-gray-900 dark:hover:text-white"
                  >
                    <div className="flex items-center gap-3.5">
                      <Icon size={20} strokeWidth={1.9} className="opacity-65" />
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
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-[14.5px] transition-all duration-150 group ${
                      isActive
                        ? 'bg-gradient-to-r from-brand-500/15 to-purple-500/10 dark:from-brand-500/25 dark:to-purple-500/15 text-brand-700 dark:text-brand-200 font-bold ring-1 ring-brand-400/30 shadow-sm'
                        : 'font-medium text-gray-700 dark:text-gray-300 hover:bg-brand-50/70 dark:hover:bg-white/[0.06] hover:text-brand-700 dark:hover:text-brand-200'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/images/fytro-emblem.jpg"
                        alt="Fytro"
                        className="w-5 h-5 rounded-full object-cover ring-1 ring-brand-400/40 transition-transform duration-200 group-hover:scale-110"
                      />
                      <span>{label}</span>
                    </div>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-brand-500/15 dark:bg-brand-400/20 text-brand-700 dark:text-brand-200">
                      AI
                    </span>
                  </Link>
                )
              }

              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-[14.5px] transition-all duration-150 group ${
                    isActive
                      ? 'bg-gray-900/[0.06] dark:bg-white/[0.09] text-gray-950 dark:text-white font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                      : 'font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-900/[0.04] dark:hover:bg-white/[0.05] hover:text-gray-950 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <Icon
                      size={20}
                      strokeWidth={isActive ? 2.4 : 1.9}
                      className={`transition-transform duration-200 group-hover:scale-105 ${
                        isActive ? 'text-brand-600 dark:text-brand-400' : ''
                      }`}
                    />
                    <span>{label}</span>
                  </div>

                  {badgeCount > 0 && (
                    <span className="text-[11px] min-w-[20px] text-center px-1.5 py-0.5 rounded-full font-bold bg-brand-600 text-white shadow-[0_2px_6px_rgba(124,58,237,0.4)]">
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </Link>
              )
            })}
          </nav>

          {/* Quick Action / Guest Auth Section in Desktop Sidebar */}
          <div className="pt-4 mt-2 border-t border-gray-200/60 dark:border-white/[0.07] space-y-2">
            {currentUser ? (
              <Link
                href="/create"
                className="w-full py-3 bg-gradient-to-b from-brand-500 to-brand-600 hover:from-brand-600 hover:to-brand-700 text-white font-bold rounded-2xl shadow-[0_4px_14px_-2px_rgba(124,58,237,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-sm"
              >
                <Feather size={17} strokeWidth={2.3} />
                <span>New Voice</span>
              </Link>
            ) : (
              <div className="space-y-2">
                <Link href="/register" className="btn-primary w-full rounded-2xl py-2.5 gap-2">
                  <UserPlus size={16} />
                  <span>Create Account</span>
                </Link>
                <Link href="/login" className="btn-secondary w-full rounded-2xl py-2.5 gap-2">
                  <LogIn size={16} />
                  <span>Log In</span>
                </Link>
              </div>
            )}
          </div>
        </aside>

        {/* ── Main Feed Content ── */}
        <div
          className={`flex-1 min-w-0 min-h-screen transition-colors duration-300 ${
            isImmersiveSanctuary
              ? 'bg-[#05030f]'
              : 'border-r border-gray-200/60 dark:border-white/[0.06] bg-transparent'
          }`}
        >
          <main
            className={
              isImmersiveSanctuary
                ? `w-full ${hideMobileDock ? '' : 'pb-20 md:pb-0'}`
                : 'max-w-2xl w-full mx-auto px-3.5 sm:px-5 py-3 md:py-5 pb-24 md:pb-8'
            }
          >
            {/* Mobile Web: inline dismissible guest CTA so it never floats over feed posts */}
            {!currentUser && !guestBannerDismissed && !isImmersiveSanctuary && (
              <div className="md:hidden mb-3 rounded-2xl bg-gray-950/95 dark:bg-[#161426] text-white py-3 px-4 shadow-md border border-white/10 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">Join Private Voices</p>
                  <p className="text-[11px] text-white/70 truncate">
                    Think with Fytro AI, speak with your Mask.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Link
                    href="/register"
                    className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-brand-600 hover:bg-brand-500 text-white transition-all"
                  >
                    Sign up
                  </Link>
                  <button
                    type="button"
                    onClick={dismissGuestBanner}
                    aria-label="Dismiss banner"
                    className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            )}
            {children}
          </main>
        </div>

        {/* ── Right Sidebar (desktop widgets, hidden on dedicated Fytro AI workspace) ── */}
        {pathname !== '/fytro' && <RightSidebar />}
      </div>

      {/* ── Guest Sticky Floating Banner (Desktop only; mobile renders inline above) ── */}
      {!currentUser && !guestBannerDismissed && (
        <div className="hidden md:flex fixed bottom-4 inset-x-4 max-w-3xl mx-auto rounded-2xl bg-gray-950/90 dark:bg-[#161426]/95 backdrop-blur-xl text-white py-3.5 px-5 shadow-2xl z-30 items-center justify-between gap-3 border border-white/10">
          <div className="text-left">
            <p className="text-sm font-bold">Join Private Voices</p>
            <p className="text-xs text-white/70">
              Think privately with Fytro AI, speak freely with your Mask, or connect openly.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/login"
              className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white border border-white/15 transition-all"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className="px-4 py-1.5 rounded-xl text-xs font-bold bg-brand-600 hover:bg-brand-500 text-white shadow-sm transition-all"
            >
              Sign up
            </Link>
            <button
              type="button"
              onClick={dismissGuestBanner}
              aria-label="Dismiss banner"
              className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X size={16} />
            </button>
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

      {/* ── Docked Bottom Nav Bar (Mobile Web — non-overlapping) ── */}
      {!hideMobileDock && (
        <nav
          aria-label="Mobile Navigation"
          className={`md:hidden fixed bottom-0 inset-x-0 z-30 border-t backdrop-blur-xl pb-[env(safe-area-inset-bottom)] transition-all duration-200 ${
            scrollChromeHidden ? 'translate-y-full opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
          } ${
            isImmersiveSanctuary
              ? 'bg-[#0b0818]/95 border-white/10'
              : 'bg-white/95 dark:bg-[#0d0d15]/95 border-gray-200/80 dark:border-white/10'
          }`}
        >
          <div className="max-w-md mx-auto flex items-center justify-around px-2 py-1.5">
            {mobileBottomNavItems.map(({ href, label, Icon, protected: isProtected }) => {
              const isActive = pathname === href || pathname.startsWith(href + '/')
              const badgeCount =
                href === '/notifications' && !pathname.startsWith('/notifications')
                  ? unreadNotifications
                  : href === '/inbox' && !pathname.startsWith('/inbox')
                  ? unreadMessages
                  : 0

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
                    className="px-3.5 py-2 rounded-full text-gray-400 active:scale-90 transition-transform"
                  >
                    <Icon size={21} strokeWidth={1.9} />
                  </button>
                )
              }

              return (
                <Link
                  key={href}
                  href={href}
                  aria-label={label}
                  className={`px-3.5 py-2 rounded-full transition-all duration-150 active:scale-90 relative flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-brand-500/15 dark:bg-brand-500/20 text-brand-600 dark:text-brand-300 font-semibold'
                      : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
                  }`}
                >
                  <div className="relative flex items-center">
                    {href === '/fytro' ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src="/images/fytro-emblem.jpg"
                        alt="Fytro"
                        className={`w-5 h-5 rounded-full object-cover ${
                          isActive ? 'ring-2 ring-brand-500' : ''
                        }`}
                      />
                    ) : (
                      <Icon size={21} strokeWidth={isActive ? 2.4 : 1.9} />
                    )}
                    {badgeCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-2 h-2 bg-brand-600 rounded-full ring-2 ring-white dark:ring-[#14141f]" />
                    )}
                  </div>
                  {isActive && <span className="text-[11px] leading-none">{label}</span>}
                </Link>
              )
            })}
          </div>
        </nav>
      )}

      {currentUser?.id && <GlobalCallListener currentUserId={currentUser.id} />}
    </div>
  )
}
