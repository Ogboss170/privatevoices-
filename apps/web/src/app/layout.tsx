import type { Metadata } from 'next'
import './globals.css'
import { WebThemeProvider } from '@/context/WebThemeContext'
import { AudioPlayerProvider } from '@/context/AudioPlayerContext'
import { ActiveSpaceProvider } from '@/context/ActiveSpaceContext'
import { GlobalStickyAudioPlayer } from '@/components/common/GlobalStickyAudioPlayer'
import { GlobalSpaceMiniPlayer } from '@/components/spaces/GlobalSpaceMiniPlayer'
import { GlobalLiveSpaceModal } from '@/components/spaces/GlobalLiveSpaceModal'

export const metadata: Metadata = {
  title: {
    default: 'Private Voices — Post, Chat with AI & Speak Anonymously',
    template: '%s | Private Voices',
  },
  description:
    'Post and interact with your community, chat with Fytro AI like Gemini or ChatGPT, send anonymous Whispers, and post anonymously behind a Mask.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'https://privatevoices.app'),
  manifest: '/manifest.json',
  icons: {
    icon: '/favicon.ico',
    apple: '/icon-192.png',
  },
  openGraph: {
    siteName: 'Private Voices',
    type: 'website',
    title: 'Private Voices — Post, Chat with AI & Speak Anonymously',
    description:
      'Post and interact with your community, chat with Fytro AI like Gemini or ChatGPT, send anonymous Whispers, and post anonymously behind a Mask.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Private Voices — Post, Chat with AI & Speak Anonymously',
    description:
      'Post and interact with your community, chat with Fytro AI like Gemini or ChatGPT, send anonymous Whispers, and post anonymously behind a Mask.',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <WebThemeProvider>
          <AudioPlayerProvider>
            <ActiveSpaceProvider>
              {children}
              <GlobalStickyAudioPlayer />
              <GlobalSpaceMiniPlayer />
              <GlobalLiveSpaceModal />
            </ActiveSpaceProvider>
          </AudioPlayerProvider>
        </WebThemeProvider>
      </body>
    </html>
  )
}
