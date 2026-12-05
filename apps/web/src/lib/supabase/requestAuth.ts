import type { NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createSupabaseServerClient } from './server'

/**
 * Resolves the authenticated Supabase user from either a Bearer token
 * (used by the mobile app) or session cookies (used by the web app).
 */
export async function getAuthenticatedUser(req: NextRequest) {
  const { user } = await getAuthenticatedContext(req)
  return user
}

/**
 * Returns both an RLS-authenticated Supabase client and the verified user
 * for both Web (cookie) and Mobile (Bearer token) requests.
 */
export async function getAuthenticatedContext(req: NextRequest) {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization')
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''

  if (bearer) {
    const tokenClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: { headers: { Authorization: `Bearer ${bearer}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      }
    )
    const {
      data: { user },
      error,
    } = await tokenClient.auth.getUser(bearer)
    if (error || !user) return { supabase: tokenClient, user: null }
    return { supabase: tokenClient, user }
  }

  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) return { supabase, user: null }
  return { supabase, user }
}
