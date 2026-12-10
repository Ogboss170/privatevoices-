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
    default: 'Private Voices — Your voice. Your thoughts. Your space.',
    template: '%s | Private Voices',
  },
  description:
    'Private Voices is an AI-powered social networking platform uniting social interaction, anonymous posts & Whispers, and Fytro AI in one connected ecosystem.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'https://privatevoices.app'),
  manifest: '/manifest.json',
  icons: {
    icon: '/favicon.ico',
    apple: '/icon-192.png',
  },
  openGraph: {
    siteName: 'Private Voices',
    type: 'website',
    title: 'Private Voices — Your voice. Your thoughts. Your space.',
    description:
      'Express yourself. Connect with people. Think freely — with social posts, anonymous expression, and Fytro AI in one ecosystem.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Private Voices — Your voice. Your thoughts. Your space.',
    description:
      'Express yourself. Connect with people. Think freely — with social posts, anonymous expression, and Fytro AI in one ecosystem.',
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
