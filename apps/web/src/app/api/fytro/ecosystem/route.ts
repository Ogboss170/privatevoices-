import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedContext } from '@/lib/supabase/requestAuth'
import { FYTRO_TOOL_REGISTRY, type FytroToolId } from '@private-voices/shared'
import { executeBackgroundTask } from '@/lib/fytro/orchestrator'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const [profRes, agentsRes, skillsRes, myWfRes, sharedWfRes, eventsRes] = await Promise.all([
    supabase.from('fytro_profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('fytro_custom_agents').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
    supabase.from('fytro_custom_skills').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
    supabase.from('fytro_workflows').select('*').eq('user_id', user.id).order('updated_at', { ascending: false }),
    supabase
      .from('fytro_workflows')
      .select('*')
      .eq('visibility', 'shared')
      .neq('user_id', user.id)
      .order('clone_count', { ascending: false })
      .limit(20),
    supabase.from('fytro_task_events').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(25),
  ])

  return NextResponse.json({
    profile: profRes.data || {
      user_id: user.id,
      default_intelligence_mode: 'quick',
      default_voice: 'serene',
      autonomy_level: 1,
      allow_memory_extraction: true,
      response_style: 'balanced',
      tone_preference: 'warm',
      proactive_cadence: 'daily',
      working_methods: [],
      auto_briefing_enabled: true,
    },
    customAgents: agentsRes.data || [],
    customSkills: skillsRes.data || [],
    myWorkflows: myWfRes.data || [],
    sharedWorkflows: sharedWfRes.data || [],
    taskEvents: eventsRes.data || [],
  })
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const action = String(body?.action || '').trim()

  if (action === 'save_profile') {
    const payload = {
      user_id: user.id,
      default_intelligence_mode: String(body?.default_intelligence_mode || 'quick'),
      default_voice: String(body?.default_voice || 'serene'),
      autonomy_level: Number(body?.autonomy_level || 1),
      allow_memory_extraction: body?.allow_memory_extraction !== false,
      response_style: ['concise', 'balanced', 'detailed'].includes(body?.response_style) ? body.response_style : 'balanced',
      tone_preference: ['warm', 'direct', 'analytical', 'creative'].includes(body?.tone_preference) ? body.tone_preference : 'warm',
      proactive_cadence: ['off', 'daily', 'weekly', 'realtime'].includes(body?.proactive_cadence) ? body.proactive_cadence : 'daily',
      working_methods: Array.isArray(body?.working_methods) ? body.working_methods.map(String).slice(0, 10) : [],
      auto_briefing_enabled: body?.auto_briefing_enabled !== false,
      updated_at: new Date().toISOString(),
    }
    const { data, error } = await supabase
      .from('fytro_profiles')
      .upsert(payload, { onConflict: 'user_id' })
      .select()
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ profile: data })
  }

  if (action === 'create_agent') {
    const name = String(body?.name || '').trim()
    const role = String(body?.role || '').trim()
    const instructions = String(body?.instructions || '').trim()
    if (!name || !role || !instructions) {
      return NextResponse.json({ error: 'Name, role, and instructions are required.' }, { status: 400 })
    }
    const validTools = (Array.isArray(body?.permitted_tools) ? body.permitted_tools : ['web_search', 'file_read'])
      .map(String)
      .filter((t: string): t is FytroToolId => t in FYTRO_TOOL_REGISTRY)
    const { data, error } = await supabase
      .from('fytro_custom_agents')
      .insert({
        user_id: user.id,
        name,
        role,
        instructions,
        permitted_tools: validTools.length ? validTools : ['web_search', 'file_read'],
        max_steps: Math.min(8, Math.max(1, Number(body?.max_steps || 4))),
        risk_level: 1,
        enabled: true,
      })
      .select()
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ agent: data })
  }

  if (action === 'toggle_agent') {
    const id = String(body?.id || '')
    const enabled = !!body?.enabled
    const { data, error } = await supabase
      .from('fytro_custom_agents')
      .update({ enabled, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ agent: data })
  }

  if (action === 'delete_agent') {
    const id = String(body?.id || '')
    await supabase.from('fytro_custom_agents').delete().eq('id', id).eq('user_id', user.id)
    return NextResponse.json({ ok: true })
  }

  if (action === 'create_skill') {
    const name = String(body?.name || '').trim()
    const category = String(body?.category || 'custom').trim()
    const description = String(body?.description || '').trim()
    const instructions = String(body?.instructions || description).trim()
    if (!name || !description) {
      return NextResponse.json({ error: 'Skill name and description are required.' }, { status: 400 })
    }
    const { data, error } = await supabase
      .from('fytro_custom_skills')
      .insert({
        user_id: user.id,
        name,
        category,
        description,
        instructions,
        permissions: ['read_context'],
        enabled: true,
      })
      .select()
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ skill: data })
  }

  if (action === 'toggle_skill') {
    const id = String(body?.id || '')
    const enabled = !!body?.enabled
    const { data, error } = await supabase
      .from('fytro_custom_skills')
      .update({ enabled, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ skill: data })
  }

  if (action === 'delete_skill') {
    const id = String(body?.id || '')
    await supabase.from('fytro_custom_skills').delete().eq('id', id).eq('user_id', user.id)
    return NextResponse.json({ ok: true })
  }

  if (action === 'create_workflow') {
    const title = String(body?.title || '').trim()
    const description = String(body?.description || '').trim()
    const visibility = body?.visibility === 'shared' ? 'shared' : 'private'
    const steps = Array.isArray(body?.steps) ? body.steps : []
    if (!title || steps.length === 0) {
      return NextResponse.json({ error: 'Workflow title and at least one step are required.' }, { status: 400 })
    }
    const { data, error } = await supabase
      .from('fytro_workflows')
      .insert({
        user_id: user.id,
        title,
        description,
        steps,
        visibility,
      })
      .select()
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ workflow: data })
  }

  if (action === 'toggle_workflow_share') {
    const id = String(body?.id || '')
    const visibility = body?.visibility === 'shared' ? 'shared' : 'private'
    const { data, error } = await supabase
      .from('fytro_workflows')
      .update({ visibility, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ workflow: data })
  }

  if (action === 'clone_workflow') {
    const sourceId = String(body?.id || '')
    const { data: src } = await supabase
      .from('fytro_workflows')
      .select('*')
      .eq('id', sourceId)
      .eq('visibility', 'shared')
      .single()
    if (!src) return NextResponse.json({ error: 'Shared workflow not found.' }, { status: 404 })

    const { data: cloned, error } = await supabase
      .from('fytro_workflows')
      .insert({
        user_id: user.id,
        title: `${src.title} (Copy)`,
        description: src.description,
        steps: src.steps,
        visibility: 'private',
        source_workflow_id: src.id,
      })
      .select()
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    await supabase
      .from('fytro_workflows')
      .update({ clone_count: (src.clone_count || 0) + 1 })
      .eq('id', src.id)

    return NextResponse.json({ workflow: cloned })
  }

  if (action === 'run_workflow') {
    const id = String(body?.id || '')
    const { data: wf } = await supabase
      .from('fytro_workflows')
      .select('*')
      .eq('id', id)
      .or(`user_id.eq.${user.id},visibility.eq.shared`)
      .single()
    if (!wf) return NextResponse.json({ error: 'Workflow not found.' }, { status: 404 })

    const steps = Array.isArray(wf.steps) ? wf.steps : []
    const combinedPrompt = steps
      .map((s: any, idx: number) => `Step ${idx + 1} (${s.agentId || 'planner'} — ${s.title}): ${s.prompt}`)
      .join('\n')

    const { data: task } = await supabase
      .from('fytro_tasks')
      .insert({
        user_id: user.id,
        title: `Workflow: ${wf.title}`,
        prompt: combinedPrompt || wf.description || wf.title,
        schedule: 'once',
        priority: 'high',
        assigned_agent_id: steps[0]?.agentId || 'planner',
        status: 'running',
      })
      .select()
      .single()

    if (task) {
      await supabase.from('fytro_task_events').insert({
        task_id: task.id,
        user_id: user.id,
        event_type: 'workflow_started',
        detail: `Started workflow "${wf.title}" (${steps.length} steps)`,
      })

      const { summary, report } = await executeBackgroundTask({
        title: task.title,
        prompt: task.prompt,
        projectContext: `Workflow execution (${steps.length} steps)`,
        enabledSkillIds: [],
      })

      const now = new Date().toISOString()
      const { data: updated } = await supabase
        .from('fytro_tasks')
        .update({ status: 'completed', last_run_at: now, result_summary: summary, result_report: report, updated_at: now })
        .eq('id', task.id)
        .select()
        .single()

      await supabase.from('fytro_task_events').insert({
        task_id: task.id,
        user_id: user.id,
        event_type: 'workflow_completed',
        detail: summary,
      })

      await supabase.from('fytro_activity').insert({
        user_id: user.id,
        task_id: task.id,
        kind: 'research_completed',
        title: `Workflow Completed: ${wf.title}`,
        summary,
      })

      return NextResponse.json({ task: updated || task })
    }
    return NextResponse.json({ error: 'Failed to start workflow task.' }, { status: 500 })
  }

  if (action === 'delete_workflow') {
    const id = String(body?.id || '')
    await supabase.from('fytro_workflows').delete().eq('id', id).eq('user_id', user.id)
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Unknown ecosystem action.' }, { status: 400 })
}
