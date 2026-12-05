import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedContext } from '@/lib/supabase/requestAuth'
import { executeBackgroundTask } from '@/lib/fytro/orchestrator'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data, error } = await supabase
    .from('fytro_tasks')
    .select('*')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ tasks: data || [] })
}

export async function POST(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const title = String(body?.title || '').trim()
  const prompt = String(body?.prompt || title).trim()
  const schedule = (['once', 'daily', 'weekly'].includes(body?.schedule) ? body.schedule : 'once') as
    | 'once'
    | 'daily'
    | 'weekly'
  const projectId = body?.projectId || null
  const runImmediately = !!body?.runImmediately
  const priority = ['low', 'medium', 'high', 'urgent'].includes(body?.priority) ? body.priority : 'medium'
  const assignedAgentId = String(body?.assignedAgentId || 'planner').trim()
  const dependsOnTaskId = body?.dependsOnTaskId || null
  const subtasks = Array.isArray(body?.subtasks) ? body.subtasks : []

  if (!title) return NextResponse.json({ error: 'Task title is required.' }, { status: 400 })

  const { data: task, error } = await supabase
    .from('fytro_tasks')
    .insert({
      user_id: user.id,
      project_id: projectId,
      title,
      prompt,
      schedule,
      priority,
      assigned_agent_id: assignedAgentId,
      depends_on_task_id: dependsOnTaskId,
      subtasks,
      status: runImmediately ? 'running' : 'pending',
    })
    .select()
    .single()

  if (error || !task) return NextResponse.json({ error: error?.message || 'Create failed' }, { status: 500 })

  await supabase.from('fytro_task_events').insert({
    task_id: task.id,
    user_id: user.id,
    event_type: 'created',
    detail: `Assigned to ${assignedAgentId} (${priority} priority)`,
  })

  if (runImmediately) {
    const executed = await runAndPersistTask(supabase, user.id, task)
    return NextResponse.json({ task: executed })
  }

  return NextResponse.json({ task })
}

export async function PATCH(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const taskId = String(body?.id || '').trim()
  const action = String(body?.action || '').trim()
  if (!taskId) return NextResponse.json({ error: 'Task id required.' }, { status: 400 })

  const { data: task, error } = await supabase
    .from('fytro_tasks')
    .select('*')
    .eq('id', taskId)
    .eq('user_id', user.id)
    .single()

  if (error || !task) return NextResponse.json({ error: 'Task not found.' }, { status: 404 })

  if (action === 'run_now') {
    const executed = await runAndPersistTask(supabase, user.id, task)
    return NextResponse.json({ task: executed })
  }

  const nextStatus = action === 'pause' ? 'paused' : action === 'resume' ? 'pending' : body?.status || task.status
  const { data: updated, error: upErr } = await supabase
    .from('fytro_tasks')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('id', task.id)
    .select()
    .single()

  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 })
  return NextResponse.json({ task: updated })
}

export async function DELETE(req: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Task id required.' }, { status: 400 })

  const { error } = await supabase.from('fytro_tasks').delete().eq('id', id).eq('user_id', user.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

async function runAndPersistTask(supabase: any, userId: string, task: any) {
  try {
    let projectContext = ''
    if (task.project_id) {
      const { data: proj } = await supabase
        .from('fytro_projects')
        .select('title, goal, current_stage')
        .eq('id', task.project_id)
        .maybeSingle()
      if (proj) {
        projectContext = `Active Project: ${proj.title} (Stage: ${proj.current_stage})\nGoal: ${proj.goal}`
      }
    }

    const { data: skillsRows } = await supabase
      .from('fytro_user_skills')
      .select('skill_id')
      .eq('user_id', userId)
      .eq('enabled', true)

    const { summary, report } = await executeBackgroundTask({
      title: task.title,
      prompt: task.prompt,
      projectContext,
      enabledSkillIds: (skillsRows || []).map((r: any) => r.skill_id),
    })

    const now = new Date().toISOString()
    const { data: updated } = await supabase
      .from('fytro_tasks')
      .update({
        status: 'completed',
        last_run_at: now,
        result_summary: summary,
        result_report: report,
        updated_at: now,
      })
      .eq('id', task.id)
      .select()
      .single()

    await supabase.from('fytro_task_events').insert({
      task_id: task.id,
      user_id: userId,
      event_type: 'completed',
      detail: summary,
    })

    await supabase.from('fytro_activity').insert({
      user_id: userId,
      project_id: task.project_id || null,
      task_id: task.id,
      kind: 'research_completed',
      title: `Completed: ${task.title}`,
      summary,
    })

    return updated || task
  } catch (err: any) {
    const now = new Date().toISOString()
    const msg = err?.message || 'Task execution failed.'
    const { data: failed } = await supabase
      .from('fytro_tasks')
      .update({
        status: 'failed',
        last_run_at: now,
        result_summary: msg,
        updated_at: now,
      })
      .eq('id', task.id)
      .select()
      .single()

    await supabase.from('fytro_task_events').insert({
      task_id: task.id,
      user_id: userId,
      event_type: 'failed',
      detail: msg,
    })

    await supabase.from('fytro_activity').insert({
      user_id: userId,
      project_id: task.project_id || null,
      task_id: task.id,
      kind: 'task_failed',
      title: `Failed: ${task.title}`,
      summary: msg,
    })

    return failed || task
  }
}
