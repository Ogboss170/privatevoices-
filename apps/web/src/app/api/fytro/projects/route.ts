import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedContext } from '@/lib/supabase/requestAuth'
import { FYTRO_DEFAULT_STAGES, type FytroProjectStage, type FytroProjectStageId } from '@private-voices/shared'
import { executeProjectStage } from '@/lib/fytro/orchestrator'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data, error } = await supabase
    .from('fytro_projects')
    .select('*')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ projects: data || [] })
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const title = String(body?.title || '').trim()
  const goal = String(body?.goal || '').trim()
  const domain = String(body?.domain || 'general').trim()

  if (!title) return NextResponse.json({ error: 'Project title is required.' }, { status: 400 })

  const initialStages: FytroProjectStage[] = FYTRO_DEFAULT_STAGES.map((s, idx) => ({
    ...s,
    status: idx === 0 ? 'in_progress' : 'pending',
  }))

  const { data, error } = await supabase
    .from('fytro_projects')
    .insert({
      user_id: user.id,
      title,
      goal: goal || title,
      domain,
      current_stage: 'discovery',
      stages: initialStages,
      status: 'active',
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ project: data })
}

export async function PATCH(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const projectId = String(body?.id || '').trim()
  const action = String(body?.action || '').trim()
  if (!projectId) return NextResponse.json({ error: 'Project id is required.' }, { status: 400 })

  const { data: project, error: fetchErr } = await supabase
    .from('fytro_projects')
    .select('*')
    .eq('id', projectId)
    .eq('user_id', user.id)
    .single()

  if (fetchErr || !project) {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 })
  }

  if (action === 'run_stage') {
    const stageId = (body?.stageId || project.current_stage) as FytroProjectStageId
    const { data: skillsRows } = await supabase
      .from('fytro_user_skills')
      .select('skill_id')
      .eq('user_id', user.id)
      .eq('enabled', true)

    const enabledSkillIds = (skillsRows || []).map((r: any) => r.skill_id)
    const stages: FytroProjectStage[] = Array.isArray(project.stages) ? project.stages : []

    const { output, nextStageId } = await executeProjectStage({
      projectTitle: project.title,
      projectGoal: project.goal,
      domain: project.domain,
      stageId,
      previousStages: stages,
      enabledSkillIds,
    })

    const now = new Date().toISOString()
    const updatedStages = stages.map((s) => {
      if (s.id === stageId) return { ...s, status: 'completed' as const, output, updatedAt: now }
      if (s.id === nextStageId && nextStageId !== stageId && s.status === 'pending') {
        return { ...s, status: 'in_progress' as const }
      }
      return s
    })

    const isDone = stageId === 'monitoring'
    const { data: updated, error: upErr } = await supabase
      .from('fytro_projects')
      .update({
        stages: updatedStages,
        current_stage: nextStageId,
        status: isDone ? 'completed' : 'active',
        updated_at: now,
      })
      .eq('id', project.id)
      .select()
      .single()

    if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 })

    // Log genuine proactive activity
    const stageLabel = FYTRO_DEFAULT_STAGES.find((s) => s.id === stageId)?.label || stageId
    await supabase.from('fytro_activity').insert({
      user_id: user.id,
      project_id: project.id,
      kind: 'document_prepared',
      title: `${stageLabel} ready: ${project.title}`,
      summary: output.split('\n\n')[0]?.slice(0, 180) || `${stageLabel} stage completed.`,
    })

    return NextResponse.json({ project: updated, stageOutput: output })
  }

  const { data: updated, error: upErr } = await supabase
    .from('fytro_projects')
    .update({
      title: body?.title ?? project.title,
      goal: body?.goal ?? project.goal,
      status: body?.status ?? project.status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', project.id)
    .select()
    .single()

  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 })
  return NextResponse.json({ project: updated })
}

export async function DELETE(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Project id required.' }, { status: 400 })

  const { error } = await supabase.from('fytro_projects').delete().eq('id', id).eq('user_id', user.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
