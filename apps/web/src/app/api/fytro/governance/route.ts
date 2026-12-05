import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedContext } from '@/lib/supabase/requestAuth'
import { FYTRO_SPECIALIST_AGENTS, FYTRO_TOOL_REGISTRY } from '@private-voices/shared'

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const [permsRes, approvalsRes, callsRes, usageRes, integrationsRes] = await Promise.all([
    supabase.from('fytro_permissions').select('*').eq('user_id', user.id),
    supabase.from('fytro_approvals').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(25),
    supabase.from('fytro_tool_calls').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(25),
    supabase.from('fytro_usage').select('tokens_total, request_count').eq('user_id', user.id),
    supabase.from('fytro_integrations').select('id, provider, status, scopes').eq('user_id', user.id),
  ])

  const usageRows = usageRes.data || []
  const totalTokens = usageRows.reduce((sum: number, r: any) => sum + (r.tokens_total || 0), 0)
  const totalRequests = usageRows.reduce((sum: number, r: any) => sum + (r.request_count || 0), 0)

  return NextResponse.json({
    agents: FYTRO_SPECIALIST_AGENTS,
    tools: Object.values(FYTRO_TOOL_REGISTRY),
    permissions: permsRes.data || [],
    approvals: approvalsRes.data || [],
    toolCalls: callsRes.data || [],
    integrations: integrationsRes.data || [],
    usage: { totalTokens, totalRequests },
  })
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const targetType = body?.targetType === 'tool' ? 'tool' : 'agent'
  const targetId = String(body?.targetId || '').trim()
  const allowed = typeof body?.allowed === 'boolean' ? body.allowed : true

  if (!targetId) return NextResponse.json({ error: 'targetId required' }, { status: 400 })

  const { data, error } = await supabase
    .from('fytro_permissions')
    .upsert(
      {
        user_id: user.id,
        target_type: targetType,
        target_id: targetId,
        allowed,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,target_type,target_id' }
    )
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ permission: data })
}

export async function PATCH(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const approvalId = String(body?.approvalId || '').trim()
  const decision = body?.decision === 'approved' ? 'approved' : 'rejected'
  if (!approvalId) return NextResponse.json({ error: 'approvalId required' }, { status: 400 })

  const { data, error } = await supabase
    .from('fytro_approvals')
    .update({ status: decision, resolved_at: new Date().toISOString() })
    .eq('id', approvalId)
    .eq('user_id', user.id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ approval: data })
}
