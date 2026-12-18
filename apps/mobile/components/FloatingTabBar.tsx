import React, { useEffect, useState } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Keyboard,
  Image,
} from 'react-native'
import { BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Home, Compass, MessageSquare, User } from 'lucide-react-native'
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated'

import { useTheme } from '../context/ThemeContext'
import { colors } from '../constants/colors'
import { useFytroChatActive, useScrollChromeHidden, setScrollChromeHidden } from '../lib/fytroUiStore'
import { supabase } from '../lib/supabase'

// ─── Brand colours ──────────────────────────────────────────────────────────
const ACCENT        = '#7c3aed'
const ACCENT_BG     = 'rgba(124, 58, 237, 0.12)'
const ACCENT_BORDER = 'rgba(124, 58, 237, 0.3)'

// ─── Animation config ────────────────────────────────────────────────────────
const ANIM_DURATION = 200
const easing        = Easing.out(Easing.cubic)

// ─── Tab meta ────────────────────────────────────────────────────────────────
const TAB_ORDER = ['index', 'explore', 'fytro', 'inbox', 'profile'] as const
type TabName = (typeof TAB_ORDER)[number]

function getLabel(name: string, t?: any): string {
  if (t) {
    switch (name) {
      case 'index':   return t.home || 'Home'
      case 'explore': return t.explore || 'Explore'
      case 'fytro':   return 'Fytro'
      case 'inbox':   return t.inbox || 'Chat'
      case 'profile': return t.profile || 'Profile'
      default:        return name
    }
  }
  switch (name) {
    case 'index':   return 'Home'
    case 'explore': return 'Explore'
    case 'fytro':   return 'Fytro'
    case 'inbox':   return 'Chat'
    case 'profile': return 'Profile'
    default:        return name
  }
}

function TabIcon({
  name,
  color,
  size,
  strokeWidth,
}: {
  name: string
  color: string
  size: number
  strokeWidth: number
}) {
  switch (name) {
    case 'index':   return <Home          color={color} size={size} strokeWidth={strokeWidth} />
    case 'explore': return <Compass       color={color} size={size} strokeWidth={strokeWidth} />
    case 'fytro':
      return (
        <Image
          source={require('../assets/images/fytro-emblem.jpg')}
          style={{
            width: size + 4,
            height: size + 4,
            borderRadius: (size + 4) / 2,
          }}
        />
      )
    case 'inbox':   return <MessageSquare color={color} size={size} strokeWidth={strokeWidth} />
    case 'profile': return <User          color={color} size={size} strokeWidth={strokeWidth} />
    default:        return <Home          color={color} size={size} strokeWidth={strokeWidth} />
  }
}

// ─── Single animated tab item ─────────────────────────────────────────────────
function AnimatedTabItem({
  routeName,
  isFocused,
  hasBadge,
  onPress,
  isDark,
  themeColors,
  t,
}: {
  routeName: string
  isFocused: boolean
  hasBadge: boolean
  onPress: () => void
  isDark: boolean
  themeColors: any
  t: any
}) {
  const progress = useSharedValue(isFocused ? 1 : 0)

  useEffect(() => {
    progress.value = withTiming(isFocused ? 1 : 0, { duration: ANIM_DURATION, easing })
  }, [isFocused])

  const pillStyle = useAnimatedStyle(() => ({
    backgroundColor: isFocused ? ACCENT_BG     : 'transparent',
    borderColor:     isFocused ? ACCENT_BORDER : 'transparent',
    borderWidth:     isFocused ? 1             : 0,
  }))

  const iconScaleStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: withTiming(isFocused ? 1.08 : 1, { duration: ANIM_DURATION, easing }) },
    ],
  }))

  const inactiveColor = isDark ? 'rgba(255, 255, 255, 0.55)' : '#737373'

  const labelStyle = useAnimatedStyle(() => ({
    color:      isFocused ? ACCENT   : inactiveColor,
    fontWeight: isFocused ? '600'    : '500',
    opacity:    isFocused ? 1        : 0.85,
  }))

  const iconColor   = isFocused ? ACCENT : inactiveColor
  const strokeWidth = isFocused ? 2.3    : 1.8

  const labelText = getLabel(routeName, t)

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={styles.tabOuter}
      accessible
      accessibilityRole="button"
      accessibilityLabel={labelText}
      accessibilityState={{ selected: isFocused }}
    >
      <Animated.View style={[styles.tabInner, pillStyle]}>
        <Animated.View style={[styles.iconWrap, iconScaleStyle]}>
          <TabIcon name={routeName} color={iconColor} size={20} strokeWidth={strokeWidth} />
          {hasBadge && <View style={[styles.dot, { borderColor: isDark ? '#121212' : '#ffffff' }]} />}
        </Animated.View>
        <Animated.Text style={[styles.label, labelStyle]}>
          {labelText}
        </Animated.Text>
      </Animated.View>
    </TouchableOpacity>
  )
}

// ─── FloatingTabBar ───────────────────────────────────────────────────────────
export function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  const { colors: themeColors, isDark, t } = useTheme()
  const [keyboardVisible, setKeyboardVisible] = useState(false)
  const [unreadInboxCount, setUnreadInboxCount] = useState(0)
  const fytroChatActive = useFytroChatActive()
  const scrollChromeHidden = useScrollChromeHidden()

  useEffect(() => {
    setScrollChromeHidden(false)
  }, [state.index])

  useEffect(() => {
    let mounted = true

    async function fetchUnreadInbox() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user || !mounted) {
          if (mounted) setUnreadInboxCount(0)
          return
        }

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
          const convIds = userConvs.map((c: { id: string }) => c.id)
          const { count: unreadDmCount } = await supabase
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .in('conversation_id', convIds)
            .eq('is_read', false)
            .neq('sender_id', user.id)

          dmCount = unreadDmCount || 0
        }

        if (mounted) {
          setUnreadInboxCount((whisperCount || 0) + dmCount)
        }
      } catch {
        // Non-blocking
      }
    }

    fetchUnreadInbox()

    const channel = supabase
      .channel('mobile-tabbar:unread')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, fetchUnreadInbox)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'whispers' }, fetchUnreadInbox)
      .subscribe()

    return () => {
      mounted = false
      supabase.removeChannel(channel)
    }
  }, [state.index])

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const subShow = Keyboard.addListener(showEvent, () => setKeyboardVisible(true))
    const subHide = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false))
    return () => {
      subShow.remove()
      subHide.remove()
    }
  }, [])

  // Never render during the create tab, while keyboard is open,
  // when scrolled down on Home/Explore, or once a Fytro conversation has started
  const activeRouteName = state.routes[state.index]?.name
  if (
    activeRouteName === 'create' ||
    keyboardVisible ||
    (activeRouteName === 'fytro' && fytroChatActive) ||
    (scrollChromeHidden && (activeRouteName === 'index' || activeRouteName === 'explore'))
  ) return null

  const handlePress = (route: (typeof state.routes)[0]) => {
    const isFocused = state.routes[state.index].key === route.key
    const event = navigation.emit({
      type: 'tabPress',
      target: route.key,
      canPreventDefault: true,
    })
    if (!isFocused && !event.defaultPrevented) {
      navigation.navigate(route.name)
    }
  }

  // Render tabs in the canonical order, skipping any route not in TAB_ORDER
  const orderedRoutes = TAB_ORDER
    .map((name) => state.routes.find((r) => r.name === name))
    .filter(Boolean) as typeof state.routes

  return (
    <View
      style={[
        styles.outerContainer,
        {
          backgroundColor: isDark ? '#0e0e14' : '#ffffff',
          borderTopColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)',
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      <View style={styles.tabsRow}>
        {orderedRoutes.map((route) => {
          const isFocused = state.routes[state.index].key === route.key
          const hasBadge =
            route.name === 'inbox' && activeRouteName !== 'inbox' && unreadInboxCount > 0
          return (
            <AnimatedTabItem
              key={route.key}
              routeName={route.name}
              isFocused={isFocused}
              hasBadge={hasBadge}
              onPress={() => handlePress(route)}
              isDark={isDark}
              themeColors={themeColors}
              t={t}
            />
          )
        })}
      </View>
    </View>
  )
}

// ─── Styles ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  outerContainer: {
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    paddingHorizontal: 8,
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // Outer touchable — generous tap target
  tabOuter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Animated pill
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 18,
  },
  iconWrap: {
    position: 'relative',
  },
  label: {
    fontSize: 9.5,
    marginTop: 3,
    letterSpacing: 0.1,
  },
  dot: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ef4444',
    borderWidth: 1,
    borderColor: 'rgba(10, 18, 36, 0.9)',
  },
})
