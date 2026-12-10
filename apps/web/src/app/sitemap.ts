import type { MetadataRoute } from 'next'
import { createClient } from '@supabase/supabase-js'

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://privatevoices.app'
  const now = new Date()

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${baseUrl}/explore`, lastModified: now, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${baseUrl}/feedback`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/privacy`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/terms`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/delete-account`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
  ]

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseAnonKey) {
    return staticRoutes
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const [{ data: profiles }, { data: communities }] = await Promise.all([
      supabase
        .from('profiles')
        .select('username, updated_at')
        .eq('is_private', false)
        .not('username', 'is', null)
        .limit(500),
      supabase
        .from('communities')
        .select('slug, created_at')
        .not('slug', 'is', null)
        .limit(200),
    ])

    const profileRoutes: MetadataRoute.Sitemap = (profiles ?? []).flatMap((p) => {
      if (!p.username) return []
      const encoded = encodeURIComponent(p.username)
      const lastMod = p.updated_at ? new Date(p.updated_at) : now
      return [
        {
          url: `${baseUrl}/${encoded}`,
          lastModified: lastMod,
          changeFrequency: 'daily' as const,
          priority: 0.7,
        },
        {
          url: `${baseUrl}/w/${encoded}`,
          lastModified: lastMod,
          changeFrequency: 'weekly' as const,
          priority: 0.6,
        },
      ]
    })

    const communityRoutes: MetadataRoute.Sitemap = (communities ?? []).flatMap((c) => {
      if (!c.slug) return []
      return [
        {
          url: `${baseUrl}/community/${encodeURIComponent(c.slug)}`,
          lastModified: c.created_at ? new Date(c.created_at) : now,
          changeFrequency: 'daily' as const,
          priority: 0.7,
        },
      ]
    })

    return [...staticRoutes, ...profileRoutes, ...communityRoutes]
  } catch {
    return staticRoutes
  }
}
