import { ImageResponse } from 'next/og'

export const runtime = 'edge'
export const alt = 'Send an Anonymous Whisper on Private Voices'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function WhisperOpenGraphImage({
  params,
}: {
  params: Promise<{ username: string }>
}) {
  const { username } = await params
  const cleanUsername = decodeURIComponent(username).replace(/^@/, '')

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
          background: 'linear-gradient(135deg, #3b0764 0%, #0f172a 60%, #000000 100%)',
          color: '#ffffff',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '28px', fontWeight: 800, color: '#e9d5ff' }}>
            Private Voices &bull; Anonymous Whispers
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '940px' }}>
          <div style={{ fontSize: '56px', fontWeight: 800, lineHeight: 1.12 }}>
            Send an Anonymous Whisper to @{cleanUsername}
          </div>
          <div style={{ fontSize: '26px', color: '#d8b4fe', lineHeight: 1.35 }}>
            Share honest thoughts without revealing your identity. Protected by safety screening.
          </div>
        </div>

        <div style={{ fontSize: '20px', color: '#c084fc' }}>
          privatevoices.app/w/{cleanUsername}
        </div>
      </div>
    ),
    { ...size }
  )
}
