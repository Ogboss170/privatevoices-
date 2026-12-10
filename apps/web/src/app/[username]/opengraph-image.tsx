import { ImageResponse } from 'next/og'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'edge'
export const alt = 'Private Voices Profile'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function ProfileOpenGraphImage({
  params,
}: {
  params: Promise<{ username: string }>
}) {
  const { username } = await params
  const cleanUsername = decodeURIComponent(username).replace(/^@/, '')

  let displayName = `@${cleanUsername}`
  let bio = 'Thought-first Voices, live Spaces & Anonymous Whispers on Private Voices.'

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (supabaseUrl && supabaseAnonKey) {
      const supabase = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
      const { data } = await supabase
        .from('profiles')
        .select('display_name, bio, is_private')
        .ilike('username', cleanUsername)
        .maybeSingle()
      if (data && !data.is_private) {
        displayName = data.display_name || `@${cleanUsername}`
        if (data.bio) bio = data.bio
      }
    }
  } catch {
    // fallback to defaults
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px',
          background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 60%, #4338ca 100%)',
          color: '#ffffff',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '26px', fontWeight: 800, color: '#c7d2fe' }}>Private Voices</span>
          <span
            style={{
              fontSize: '20px',
              padding: '8px 20px',
              borderRadius: '999px',
              background: 'rgba(255,255,255,0.12)',
            }}
          >
            @{cleanUsername}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '960px' }}>
          <div style={{ fontSize: '58px', fontWeight: 800, lineHeight: 1.1 }}>{displayName}</div>
          <div style={{ fontSize: '26px', color: '#e0e7ff', lineHeight: 1.35 }}>
            {bio.slice(0, 140)}
          </div>
        </div>

        <div style={{ fontSize: '20px', color: '#a5b4fc' }}>
          privatevoices.app/{cleanUsername}
        </div>
      </div>
    ),
    { ...size }
  )
}
