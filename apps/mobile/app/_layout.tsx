import { useEffect, useState } from 'react'
import { Slot, useRouter, useSegments } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import * as Sentry from '@sentry/react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from '../lib/supabase'
import { registerForPushNotificationsAsync, setupNotificationListeners } from '../lib/pushNotifications'
import { ONBOARDING_STORAGE_KEY } from './onboarding'
import { ThemeProvider } from '../context/ThemeContext'
import { MobileGlobalCallListener } from '../components/MobileGlobalCallListener'

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  sendDefaultPii: true,
  tracesSampleRate: __DEV__ ? 1.0 : 0.1,
  profilesSampleRate: __DEV__ ? 1.0 : 0.1,
  enableLogs: true,
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
  integrations: [
    Sentry.mobileReplayIntegration(),
    Sentry.feedbackIntegration(),
  ],
})

// Keep splash screen visible while initializing app state
SplashScreen.preventAutoHideAsync()

/**
 * Root layout — handles native splash screen, onboarding check,
 * Supabase auth state changes, redirects, and push notification tokens.
 */
function RootLayout() {
  const router = useRouter()
  const segments = useSegments()
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    let isMounted = true

    async function prepareApp() {
      try {
        const hasCompletedOnboarding = await AsyncStorage.getItem(ONBOARDING_STORAGE_KEY)
        const { data: { session } } = await supabase.auth.getSession()

        const inAuthGroup = segments[0] === '(auth)'
        const inOnboarding = segments[0] === 'onboarding'
        const inResetPassword = (segments as string[]).includes('reset-password') || (segments as string[]).includes('forgot-password')

        // Direct feed access for all users:
        // First-time users see onboarding if not completed, but after that (or on skip),
        // guests and authenticated users both land straight into the main tabs/feed
        if (hasCompletedOnboarding !== 'true' && !inOnboarding) {
          router.replace('/onboarding')
        } else if (hasCompletedOnboarding === 'true') {
          if (session && (inAuthGroup || inOnboarding) && !inResetPassword) {
            router.replace('/(tabs)')
          }
        }

        if (session?.user) {
          registerForPushNotificationsAsync(session.user.id)
        }
      } catch {
        // Fallback gracefully on storage error
      } finally {
        if (isMounted) {
          setIsReady(true)
          await SplashScreen.hideAsync()
        }
      }
    }

    prepareApp()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        const hasCompletedOnboarding = await AsyncStorage.getItem(ONBOARDING_STORAGE_KEY)
        const inAuthGroup = segments[0] === '(auth)'
        const inOnboarding = segments[0] === 'onboarding'
        const inResetPassword = (segments as string[]).includes('reset-password') || (segments as string[]).includes('forgot-password')

        if (hasCompletedOnboarding !== 'true' && !inOnboarding) {
          router.replace('/onboarding')
        } else if (hasCompletedOnboarding === 'true') {
          if (_event === 'PASSWORD_RECOVERY') {
            router.replace('/(auth)/reset-password' as any)
          } else if (session && (inAuthGroup || inOnboarding) && !inResetPassword) {
            router.replace('/(tabs)')
          }
        }

        if (session?.user) {
          registerForPushNotificationsAsync(session.user.id)
        }
      }
    )

    const removeListener = setupNotificationListeners((targetUrl) => {
      if (targetUrl) {
        try {
          router.push(targetUrl as any)
        } catch {
          // Fallback if route formatting varies
        }
      }
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
      removeListener()
    }
  }, [segments, router])

  if (!isReady) {
    return null
  }

  return (
    <ThemeProvider>
      <Slot />
      <MobileGlobalCallListener />
    </ThemeProvider>
  )
}

export default Sentry.wrap(RootLayout)
