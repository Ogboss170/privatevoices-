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
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <div className="min-h-screen bg-white text-gray-900 flex flex-col">
      {/* Header / Navbar */}
      <header className="border-b border-gray-100 bg-white/85 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-600 flex items-center justify-center text-white shadow-sm">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 2C6.48 2 2 6.48 2 12C2 14.05 2.61 15.96 3.65 17.56L2 22L6.44 20.35C8.04 21.39 9.95 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2Z"
                  fill="white"
                />
              </svg>
            </div>
            <span className="font-bold text-lg text-gray-900 tracking-tight">Private Voices</span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-gray-600">
            <a href="#ecosystem" className="hover:text-gray-900 transition-colors">Ecosystem</a>
            <a href="#fytro" className="hover:text-gray-900 transition-colors">Fytro</a>
            <a href="#spaces" className="hover:text-gray-900 transition-colors">Spaces</a>
            <Link href="/privacy" className="hover:text-gray-900 transition-colors">Privacy</Link>
          </nav>

          <div className="flex items-center gap-3">
            {user ? (
              <Link href="/feed" className="btn-primary flex items-center gap-2 text-sm">
                <span>Go to Feed</span>
                <ArrowRight size={16} />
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
      <section className="max-w-5xl mx-auto px-6 pt-20 pb-16 text-center flex flex-col items-center">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-50 border border-brand-200 text-brand-700 text-xs font-semibold mb-6">
          <Sparkles size={14} />
          <span>An AI-Powered Social Ecosystem for Honest Expression</span>
        </div>

        <h1 className="text-4xl md:text-6xl font-extrabold text-gray-900 tracking-tight max-w-3xl leading-tight">
          Your voice. Your thoughts. <span className="text-brand-600">Your space.</span>
        </h1>

        <p className="mt-5 text-base sm:text-lg font-semibold text-gray-800 max-w-2xl">
          Think privately with AI. Speak freely with your Mask. Connect openly as yourself.
        </p>

        <p className="mt-3 text-base text-gray-600 max-w-2xl leading-relaxed">
          Start on Day 1 with your private Fytro AI companion and Journal — then graduate effortlessly into Masked anonymous posts, one-way Anonymous Whispers, live Spaces, and open social conversations.
        </p>

        <div className="mt-10 flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
          <Link
            href={user ? '/feed' : '/register'}
            className="btn-primary w-full sm:w-auto px-8 py-3.5 text-base shadow-lg shadow-brand-500/20"
          >
            {user ? 'Open Your Feed' : 'Create Your Account'}
          </Link>
          <Link href={user ? '/fytro' : '/login'} className="btn-secondary w-full sm:w-auto px-8 py-3.5 text-base">
            {user ? 'Enter Fytro Mind Space' : 'Sign In'}
          </Link>
        </div>
      </section>

      {/* Fytro & Spaces Introductions */}
      <section id="fytro" className="max-w-6xl mx-auto px-6 py-12 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-8 border border-indigo-800/40 shadow-xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-semibold">
              <Bot size={14} />
              <span>AI-Protected Expression &bull; Fytro</span>
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight">
              Think privately with AI — and scrub clues before you post.
            </h2>
            <p className="text-sm text-indigo-100/85 leading-relaxed">
              At the heart of Private Voices is <strong>Fytro</strong>, your zero-judgment AI partner. Process unfiltered thoughts, brainstorm or research ideas, run <strong>Anonymity Shield</strong> to strip identifying details before posting masked, and keep your inbox shielded from abuse.
            </p>
            <div className="pt-2 flex flex-wrap gap-2 text-xs text-indigo-200">
              <span className="px-2.5 py-1 rounded-lg bg-white/10">Conversational AI Chat</span>
              <span className="px-2.5 py-1 rounded-lg bg-white/10">Anonymity Shield Audit</span>
              <span className="px-2.5 py-1 rounded-lg bg-white/10">User-Controlled Memory</span>
            </div>
          </div>

          <div id="spaces" className="rounded-3xl bg-gradient-to-br from-purple-50 via-white to-indigo-50 p-8 border border-purple-200/70 shadow-sm space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-100 text-purple-700 text-xs font-semibold">
              <Radio size={14} />
              <span>Meet Spaces &bull; Live Audio Lounges</span>
            </div>
            <h2 className="text-2xl font-extrabold text-gray-900 tracking-tight">
              Real-time conversations anchored around a thought.
            </h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              Spaces are live voice lounges built for substantive dialogue instead of noise. Hosts pin a central thought prompt, invite speakers on stage, and let participants join openly or with <strong>Masked Voices</strong> and optional voice modifiers.
            </p>
            <div className="pt-2 flex flex-wrap gap-2 text-xs text-purple-700 font-medium">
              <span className="px-2.5 py-1 rounded-lg bg-purple-100/80">Pinned Thought Prompts</span>
              <span className="px-2.5 py-1 rounded-lg bg-purple-100/80">Masked Speaker Support</span>
              <span className="px-2.5 py-1 rounded-lg bg-purple-100/80">Live Voice Rooms</span>
            </div>
          </div>
        </div>
      </section>

      {/* Complete Ecosystem Grid */}
      <section id="ecosystem" className="max-w-6xl mx-auto px-6 py-12 w-full">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight">
            Express yourself. Connect with people. Think freely.
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            Whether you want to express yourself, connect with people, speak anonymously, or explore your thoughts with AI, Private Voices gives you a space to do it all.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 text-left">
          <div className="card p-6 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
              <Mic size={20} />
            </div>
            <h3 className="font-bold text-gray-900 text-lg mb-2">Public, Masked &amp; Anonymous Modes</h3>
            <p className="text-gray-500 text-sm leading-relaxed">
              Switch effortlessly between your <strong>Public</strong> profile, a scoped <strong>Masked</strong> persona in feeds and threads, and <strong>Anonymous</strong> Whispers or Spaces — protected by platform safety guardrails.
            </p>
          </div>

          <div className="card p-6 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
              <EyeOff size={20} />
            </div>
            <h3 className="font-bold text-gray-900 text-lg mb-2">Anonymous Whispers</h3>
            <p className="text-gray-500 text-sm leading-relaxed">
              Receive one-way anonymous messages via your personal link without exposing sender IDs, backed by automated safety screening and audience controls.
            </p>
          </div>

          <div className="card p-6 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
              <MessageSquare size={20} />
            </div>
            <h3 className="font-bold text-gray-900 text-lg mb-2">Private DMs &amp; Live Calls</h3>
            <p className="text-gray-500 text-sm leading-relaxed">
              Direct messaging with client-side Web E2EE when both parties have Web keys registered, plus peer-to-peer WebRTC audio and video calls.
            </p>
          </div>

          <div className="card p-6 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
              <Users size={20} />
            </div>
            <h3 className="font-bold text-gray-900 text-lg mb-2">Topic Communities</h3>
            <p className="text-gray-500 text-sm leading-relaxed">
              Join focused communities with clear rules, thoughtful prompts, and moderated spaces built for real conversation.
            </p>
          </div>

          <div className="card p-6 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
              <Shield size={20} />
            </div>
            <h3 className="font-bold text-gray-900 text-lg mb-2">Transparent Privacy Controls</h3>
            <p className="text-gray-500 text-sm leading-relaxed">
              Choose who can whisper or message you, manage blocks and mutes, export your data in JSON, or permanently delete your account anytime.
            </p>
          </div>

          <div className="card p-6 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
              <Lock size={20} />
            </div>
            <h3 className="font-bold text-gray-900 text-lg mb-2">Built for Web, iOS &amp; Android</h3>
            <p className="text-gray-500 text-sm leading-relaxed">
              Stay in sync across desktop and mobile with unified feeds, Whispers, Communities, Spaces, and Fytro.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-gray-100 py-8 bg-gray-50 text-center text-xs text-gray-500">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>&copy; {new Date().getFullYear()} Private Voices. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-6">
            <Link href="/feedback" className="hover:text-gray-800">Feedback &amp; Bugs</Link>
            <Link href="/privacy" className="hover:text-gray-800">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-gray-800">Terms of Service</Link>
            <Link href="/delete-account" className="hover:text-gray-800">Delete Account</Link>
            <Link href="/login" className="hover:text-gray-800">Sign In</Link>
            <Link href="/register" className="hover:text-gray-800">Sign Up</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
