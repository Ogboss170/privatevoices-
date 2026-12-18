import { Metadata } from 'next'
import Link from 'next/link'
import PublicWhisperForm from './PublicWhisperForm'
import { createSupabaseServerClient } from '@/lib/supabase/server'

interface PageProps {
  params: Promise<{ username: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resolvedParams = await params
  const rawUsername = decodeURIComponent(resolvedParams.username)
  const cleanUsername = rawUsername.replace(/^@/, '')

  const title = `Send an Anonymous Whisper to @${cleanUsername}`
  const description = `Receive honest thoughts from people around you — anonymously on Private Voices.`
  const canonicalPath = `/w/${encodeURIComponent(cleanUsername)}`

  return {
    title,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title: `${title} | Private Voices`,
      description,
      url: canonicalPath,
      type: 'website',
      siteName: 'Private Voices',
      images: [{ url: `${canonicalPath}/opengraph-image`, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | Private Voices`,
      description,
      images: [`${canonicalPath}/opengraph-image`],
    },
  }
}

export default async function PublicWhisperPage({ params }: PageProps) {
  const resolvedParams = await params
  const rawUsername = decodeURIComponent(resolvedParams.username)
  const cleanUsername = rawUsername.replace(/^@/, '')

  // Fetch recipient public profile server-side
  const supabase = await createSupabaseServerClient()
  const { data: recipient } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, bio, is_verified')
    .ilike('username', cleanUsername)
    .maybeSingle()

  let whisperVisibility = 'anyone'
  let allowNonMembers = true
  let requireModeration = false
  let blockedWords: string[] = []

  const { data: authData } = await supabase.auth.getUser()
  const isSignedIn = Boolean(authData?.user)

  if (recipient) {
    const { data: priv } = await supabase
      .from('privacy_settings')
      .select('whisper_visibility, whisper_allow_non_members, whisper_require_moderation, whisper_blocked_words')
      .eq('user_id', recipient.id)
      .maybeSingle()
    if (priv?.whisper_visibility) whisperVisibility = priv.whisper_visibility
    if (typeof priv?.whisper_allow_non_members === 'boolean') allowNonMembers = priv.whisper_allow_non_members
    if (typeof priv?.whisper_require_moderation === 'boolean') requireModeration = priv.whisper_require_moderation
    if (Array.isArray(priv?.whisper_blocked_words)) blockedWords = priv.whisper_blocked_words
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-purple-900 via-slate-900 to-black text-white flex flex-col justify-between p-4 sm:p-6">
      <header className="max-w-md mx-auto w-full pt-4 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <span className="text-2xl">🤫</span>
          <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
            Private Voices
          </span>
        </div>
        <span className="text-xs px-2.5 py-1 bg-white/10 backdrop-blur-md rounded-full text-purple-200 border border-white/10 font-medium">
          Anonymous Whispers
        </span>
      </header>

      <main className="max-w-md mx-auto w-full py-8 my-auto">
        <PublicWhisperForm
          recipient={recipient}
          cleanUsername={cleanUsername}
          whisperVisibility={whisperVisibility}
          allowNonMembers={allowNonMembers}
          requireModeration={requireModeration}
          blockedWords={blockedWords}
          isSignedIn={isSignedIn}
        />
      </main>

      <footer className="max-w-md mx-auto w-full pb-4 text-center space-y-2">
        <p className="text-xs text-gray-300">
          Sender IDs are never stored on Whispers or shared with recipients. Automated safety screening checks text before delivery.
        </p>
        <p className="text-[11px] text-gray-500">
          Private Voices &copy; {new Date().getFullYear()} &bull;{' '}
          <Link href="/privacy#whispers" className="underline hover:text-purple-300">
            How Whisper Protection Works
          </Link>
        </p>
      </footer>
    </div>
  )
}
