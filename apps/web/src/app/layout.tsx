import type { Metadata } from 'next'
import './globals.css'
import { WebThemeProvider } from '@/context/WebThemeContext'
import { AudioPlayerProvider } from '@/context/AudioPlayerContext'
import { ActiveSpaceProvider } from '@/context/ActiveSpaceContext'
import { GlobalStickyAudioPlayer } from '@/components/common/GlobalStickyAudioPlayer'
import { GlobalSpaceMiniPlayer } from '@/components/spaces/GlobalSpaceMiniPlayer'
import { GlobalLiveSpaceModal } from '@/components/spaces/GlobalLiveSpaceModal'
import { ToastProvider } from '@/components/common/ToastProvider'

export const metadata: Metadata = {
  title: {
    default: 'Private Voices — Your voice. Your thoughts. Your space.',
    template: '%s | Private Voices',
  },
  description:
    'An AI-powered social ecosystem built for honest expression. Think privately with AI. Speak freely with your Mask. Connect openly as yourself.',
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
      'Think privately with AI. Speak freely with your Mask. Connect openly as yourself.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Private Voices — Your voice. Your thoughts. Your space.',
    description:
      'Think privately with AI. Speak freely with your Mask. Connect openly as yourself.',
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
              <ToastProvider>
                {children}
                <GlobalStickyAudioPlayer />
                <GlobalSpaceMiniPlayer />
                <GlobalLiveSpaceModal />
              </ToastProvider>
            </ActiveSpaceProvider>
          </AudioPlayerProvider>
        </WebThemeProvider>
      </body>
    </html>
  )
}
