import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://privatevoices.app'

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/explore', '/feedback', '/privacy', '/terms', '/delete-account', '/w/'],
        disallow: [
          '/api/',
          '/settings',
          '/inbox',
          '/notifications',
          '/saved',
          '/journal',
          '/fytro',
          '/create',
          '/call-bridge',
          '/login',
          '/register',
          '/forgot-password',
          '/reset-password',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
