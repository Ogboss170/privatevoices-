import { ImageResponse } from 'next/og'

export const runtime = 'edge'
export const alt = 'Private Voices — Thought-First Social & Mind Space'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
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
          background: 'linear-gradient(135deg, #0f172a 0%, #312e81 55%, #1e1b4b 100%)',
          color: '#ffffff',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: '#6366f1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '28px',
              fontWeight: 800,
            }}
          >
            PV
          </div>
          <span style={{ fontSize: '30px', fontWeight: 800 }}>Private Voices</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '900px' }}>
          <div style={{ fontSize: '56px', fontWeight: 800, lineHeight: 1.12 }}>
            Think out loud. Share openly or masked. Own your voice.
          </div>
          <div style={{ fontSize: '26px', color: '#c7d2fe', lineHeight: 1.35 }}>
            Thought-first feed &bull; Fytro Mind Space &bull; Live Audio Spaces &bull; Anonymous Whispers
          </div>
        </div>

        <div style={{ fontSize: '20px', color: '#a5b4fc' }}>privatevoices.app</div>
      </div>
    ),
    { ...size }
  )
}
