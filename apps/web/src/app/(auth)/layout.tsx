import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Sign in — Private Voices',
}

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen relative overflow-hidden bg-[#f8f8fb] dark:bg-[#09090f] flex items-center justify-center p-4 transition-colors">
      {/* Soft ambient radial glows */}
      <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[360px] rounded-full bg-brand-500/15 dark:bg-brand-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-36 -right-24 w-[380px] h-[380px] rounded-full bg-indigo-500/10 dark:bg-indigo-500/15 blur-3xl" />

      <div className="w-full max-w-md relative z-10">
        {/* Logo */}
        <div className="text-center mb-7">
          <Link
            href="/"
            className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-[0_6px_20px_-4px_rgba(124,58,237,0.5)] ring-1 ring-white/25 mb-3.5 hover:scale-105 transition-transform"
          >
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M12 2C6.48 2 2 6.48 2 12C2 14.05 2.61 15.96 3.65 17.56L2 22L6.44 20.35C8.04 21.39 9.95 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2Z"
                fill="white"
              />
            </svg>
          </Link>
          <h1 className="text-2xl font-extrabold text-gray-950 dark:text-white tracking-tight">
            Private Voices
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Think privately. Speak freely. Connect openly.
          </p>
        </div>

        <div className="card p-7 sm:p-8">
          {children}
        </div>
      </div>
    </div>
  )
}
