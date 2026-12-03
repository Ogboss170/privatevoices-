import React from 'react'
import { Tabs } from 'expo-router'
import { FloatingTabBar } from '../../components/FloatingTabBar'

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      {/* 1 — Home */}
      <Tabs.Screen
        name="index"
        options={{ title: 'Home' }}
      />
      {/* 2 — Explore */}
      <Tabs.Screen
        name="explore"
        options={{ title: 'Explore' }}
      />
      {/* 3 — Fytro */}
      <Tabs.Screen
        name="fytro"
        options={{ title: 'Fytro' }}
      />
      {/* 4 — Chat */}
      <Tabs.Screen
        name="inbox"
        options={{ title: 'Chat' }}
      />
      {/* 5 — Profile */}
      <Tabs.Screen
        name="profile"
        options={{ title: 'Profile' }}
      />
      {/* Hidden tab routes kept for Expo Router resolution */}
      <Tabs.Screen
        name="communities"
        options={{ href: null, headerShown: false }}
      />
      <Tabs.Screen
        name="create"
        options={{ href: null, headerShown: false }}
      />
    </Tabs>
  )
}
