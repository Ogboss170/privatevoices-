import type { NextRequest } from 'next/server'
import { createSupabaseServerClient } from './server'

/**
 * Resolves the authenticated Supabase user from either a Bearer token
 * (used by the mobile app) or session cookies (used by the web app).
 */
export async function getAuthenticatedUser(req: NextRequest) {
  const supabase = await createSupabaseServerClient()
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization')
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''

  const {
    data: { user },
    error,
  } = bearer ? await supabase.auth.getUser(bearer) : await supabase.auth.getUser()

  if (error || !user) return null
  return user
}
