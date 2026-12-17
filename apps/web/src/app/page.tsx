import Link from 'next/link'
import {
  Shield,
  MessageSquare,
  Users,
  Lock,
  ArrowRight,
  Sparkles,
  Mic,
  Radio,
  Bot,
  EyeOff,
} from 'lucide-react'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export default async function LandingPage() {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return (
    <div className="min-h-screen relative overflow-x-hidden bg-[#f8f8fb] dark:bg-[#09090f] text-gray-900 dark:text-gray-100 flex flex-col transition-colors">
      {/* Ambient top aurora wash */}
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[440px] rounded-full bg-gradient-to-b from-brand-500/15 via-indigo-500/5 to-transparent blur-3xl" />

      {/* Header / Navbar */}
      <header className="border-b border-gray-200/65 dark:border-white/[0.07] bg-white/80 dark:bg-[#09090f]/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center text-white shadow-[0_4px_14px_-2px_rgba(124,58,237,0.45)] ring-1 ring-white/20">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 2C6.48 2 2 6.48 2 12C2 14.05 2.61 15.96 3.65 17.56L2 22L6.44 20.35C8.04 21.39 9.95 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2Z"
                  fill="white"
                />
              </svg>
            </div>
            <span className="font-extrabold text-lg text-gray-950 dark:text-white tracking-tight">
              Private Voices
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-gray-600 dark:text-gray-300">
            <a href="#ecosystem" className="hover:text-gray-950 dark:hover:text-white transition-colors">
              Ecosystem
            </a>
            <a href="#fytro" className="hover:text-gray-950 dark:hover:text-white transition-colors">
              Fytro AI
            </a>
            <a href="#spaces" className="hover:text-gray-950 dark:hover:text-white transition-colors">
              Spaces
            </a>
            <Link href="/privacy" className="hover:text-gray-950 dark:hover:text-white transition-colors">
              Privacy
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link href="/feed" className="btn-primary flex items-center gap-2 text-sm">
                <span>Open Feed</span>
                <ArrowRight size={15} />
              </Link>
            ) : (
              <>
                <Link href="/login" className="btn-secondary text-sm px-4 py-2">
                  Sign In
                </Link>
                <Link href="/register" className="btn-primary text-sm px-4 py-2">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative z-10 max-w-5xl mx-auto px-6 pt-20 pb-16 text-center flex flex-col items-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/90 dark:bg-white/[0.06] border border-brand-200/80 dark:border-brand-400/25 text-brand-700 dark:text-brand-300 text-xs font-semibold shadow-sm mb-7 backdrop-blur-sm">
          <Sparkles size={13} />
          <span>An AI-Powered Social Ecosystem for Honest Expression</span>
        </div>

        <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-gray-950 dark:text-white tracking-tight max-w-3xl leading-[1.1]">
          Your voice. Your thoughts.{' '}
          <span className="bg-gradient-to-r from-brand-600 via-purple-600 to-indigo-600 dark:from-brand-400 dark:via-purple-400 dark:to-indigo-400 bg-clip-text text-transparent">
            Your space.
          </span>
        </h1>

        <p className="mt-5 text-base sm:text-lg font-semibold text-gray-800 dark:text-gray-200 max-w-2xl">
          Think privately with AI. Speak freely with your Mask. Connect openly as yourself.
        </p>

        <p className="mt-3 text-sm sm:text-base text-gray-500 dark:text-gray-400 max-w-2xl leading-relaxed">
          Start on Day 1 with your private Fytro AI companion and encrypted Journal — then flow naturally into Masked anonymous posts, shielded Whispers, live Spaces, and open communities.
        </p>

        <div className="mt-10 flex flex-col sm:flex-row items-center gap-3.5 w-full sm:w-auto">
          <Link
            href={user ? '/feed' : '/register'}
            className="btn-primary w-full sm:w-auto px-8 py-3.5 text-base rounded-2xl"
          >
            {user ? 'Open Your Feed' : 'Create Your Account'}
          </Link>
          <Link
            href={user ? '/fytro' : '/login'}
            className="btn-secondary w-full sm:w-auto px-8 py-3.5 text-base rounded-2xl"
          >
            {user ? 'Enter Fytro Mind Space' : 'Sign In'}
          </Link>
        </div>
      </section>

      {/* Fytro & Spaces Introductions */}
      <section id="fytro" className="relative z-10 max-w-6xl mx-auto px-6 py-10 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-gradient-to-br from-[#0b071b] via-[#130d2e] to-[#090714] text-white p-8 border border-white/10 shadow-[0_20px_50px_-16px_rgba(46,16,101,0.55)] space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-500/20 border border-brand-400/30 text-brand-200 text-xs font-semibold">
              <Bot size={14} />
              <span>AI-Protected Expression &bull; Fytro</span>
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight">
              Think privately with AI — and scrub clues before you post.
            </h2>
            <p className="text-sm text-indigo-100/80 leading-relaxed">
              At the heart of Private Voices is <strong>Fytro</strong>, your zero-judgment thinking partner. Process unfiltered thoughts, brainstorm ideas, run <strong>Anonymity Shield</strong> to strip identifying details before posting masked, and keep your inbox protected.
            </p>
            <div className="pt-2 flex flex-wrap gap-2 text-xs text-indigo-200/90">
              <span className="px-3 py-1 rounded-full bg-white/[0.08] border border-white/10">Conversational AI</span>
              <span className="px-3 py-1 rounded-full bg-white/[0.08] border border-white/10">Anonymity Shield</span>
              <span className="px-3 py-1 rounded-full bg-white/[0.08] border border-white/10">Isolated Memory Vault</span>
            </div>
          </div>

          <div
            id="spaces"
            className="card rounded-3xl bg-gradient-to-br from-white via-brand-50/40 to-indigo-50/50 dark:from-[#12121d] dark:via-[#161329] dark:to-[#11111a] p-8 space-y-4"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-500/15 text-brand-700 dark:text-brand-300 text-xs font-semibold">
              <Radio size={14} />
              <span>Meet Spaces &bull; Live Audio Lounges</span>
            </div>
            <h2 className="text-2xl font-extrabold text-gray-950 dark:text-white tracking-tight">
              Real-time conversations anchored around a thought.
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
              Spaces are live voice lounges built for substantive dialogue instead of noise. Hosts pin a central thought prompt, invite speakers on stage, and let participants join openly or with <strong>Masked Voices</strong>.
            </p>
            <div className="pt-2 flex flex-wrap gap-2 text-xs text-brand-700 dark:text-brand-300 font-medium">
              <span className="px-3 py-1 rounded-full bg-brand-500/10">Pinned Thought Prompts</span>
              <span className="px-3 py-1 rounded-full bg-brand-500/10">Masked Speaker Support</span>
              <span className="px-3 py-1 rounded-full bg-brand-500/10">Live Voice Rooms</span>
            </div>
          </div>
        </div>
      </section>

      {/* Complete Ecosystem Grid */}
      <section id="ecosystem" className="relative z-10 max-w-6xl mx-auto px-6 py-12 w-full">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-2xl md:text-3xl font-extrabold text-gray-950 dark:text-white tracking-tight">
            Express yourself. Connect with people. Think freely.
          </h2>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            One connected ecosystem where social interaction, anonymous expression, private communication, and AI intelligence reinforce one another.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 text-left">
          {[
            {
              Icon: Mic,
              title: 'Public, Masked & Anonymous Modes',
              body: 'Switch seamlessly between your Public profile, a thread-scoped Masked persona, and Anonymous Whispers or Spaces.',
            },
            {
              Icon: EyeOff,
              title: 'Anonymous Whispers',
              body: 'Receive anonymous messages via your personal link without exposing sender IDs, backed by recipient filters and silent blocks.',
            },
            {
              Icon: MessageSquare,
              title: 'Private DMs & Live Calls',
              body: 'Direct messaging with client-side E2EE key exchange plus peer-to-peer WebRTC audio and video calling.',
            },
            {
              Icon: Users,
              title: 'Topic Communities',
              body: 'Join focused communities with clear rules, subchannels, events, and flexible Public or Masked participation.',
            },
            {
              Icon: Shield,
              title: 'Transparent Privacy Controls',
              body: 'Control profile visibility, Whisper permissions, Fytro Memory Vault, JSON data exports, and full account deletion.',
            },
            {
              Icon: Lock,
              title: 'Unified Across Web & Mobile',
              body: 'Stay seamlessly in sync across desktop and mobile with unified feeds, Whispers, Communities, Spaces, and Fytro.',
            },
          ].map(({ Icon, title, body }) => (
            <div
              key={title}
              className="card p-6 hover:-translate-y-0.5 hover:border-brand-300/70 dark:hover:border-brand-500/35 transition-all duration-200"
            >
              <div className="w-10 h-10 rounded-xl bg-brand-500/10 dark:bg-brand-400/15 text-brand-600 dark:text-brand-300 flex items-center justify-center mb-4">
                <Icon size={20} />
              </div>
              <h3 className="font-bold text-gray-950 dark:text-white text-base mb-2">{title}</h3>
              <p className="text-gray-500 dark:text-gray-400 text-sm leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-gray-200/70 dark:border-white/[0.07] py-8 bg-white/60 dark:bg-[#0d0d15]/60 backdrop-blur-md text-center text-xs text-gray-500 dark:text-gray-400">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>&copy; {new Date().getFullYear()} Private Voices. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-6">
            <Link href="/feedback" className="hover:text-gray-900 dark:hover:text-white transition-colors">
              Feedback &amp; Bugs
            </Link>
            <Link href="/privacy" className="hover:text-gray-900 dark:hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-gray-900 dark:hover:text-white transition-colors">
              Terms of Service
            </Link>
            <Link href="/delete-account" className="hover:text-gray-900 dark:hover:text-white transition-colors">
              Delete Account
            </Link>
            <Link href="/login" className="hover:text-gray-900 dark:hover:text-white transition-colors">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-gray-900 dark:hover:text-white transition-colors">
              Sign Up
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
