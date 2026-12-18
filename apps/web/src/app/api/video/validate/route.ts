import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedContext } from '@/lib/supabase/requestAuth'
import { validateVideoDuration } from '@private-voices/shared'

const MAX_VIDEO_BYTES = 104_857_600 // 100MB

export async function POST(req: NextRequest) {
  try {
    const { user } = await getAuthenticatedContext(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const videoUrl = typeof body?.videoUrl === 'string' ? body.videoUrl.trim() : ''
    const videoMeta = body?.videoMeta ?? null

    if (videoUrl) {
      let parsed: URL
      try {
        parsed = new URL(videoUrl)
      } catch {
        return NextResponse.json({ error: 'Invalid videoUrl format.' }, { status: 400 })
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return NextResponse.json({ error: 'Unsupported videoUrl protocol.' }, { status: 400 })
      }

      // Best-effort remote header check for content-type and 100MB cap
      try {
        const head = await fetch(videoUrl, { method: 'HEAD' })
        if (head.ok) {
          const contentType = head.headers.get('content-type') || ''
          if (contentType && !contentType.startsWith('video/') && !contentType.includes('octet-stream')) {
            return NextResponse.json({ error: 'Uploaded file is not a valid video.' }, { status: 400 })
          }
          const contentLength = Number(head.headers.get('content-length') || '0')
          if (Number.isFinite(contentLength) && contentLength > MAX_VIDEO_BYTES) {
            return NextResponse.json({ error: 'Video exceeds the 100MB storage limit.' }, { status: 400 })
          }
        }
      } catch {
        // Non-blocking if storage host rejects HEAD requests
      }
    }

    const check = validateVideoDuration(videoMeta)
    if (!check.valid) {
      return NextResponse.json(
        { error: check.reason || 'Video duration exceeds 60 seconds.', valid: false },
        { status: 400 }
      )
    }

    return NextResponse.json({
      valid: true,
      effectiveDuration: check.effectiveDuration ?? null,
    })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to validate video.' },
      { status: 500 }
    )
  }
}
