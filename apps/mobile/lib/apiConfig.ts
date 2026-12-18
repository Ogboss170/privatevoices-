/**
 * Centralized base URL for Web API endpoints and WebRTC call-bridge pages
 * consumed by the Mobile app.
 */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://private-voices-web.vercel.app'
