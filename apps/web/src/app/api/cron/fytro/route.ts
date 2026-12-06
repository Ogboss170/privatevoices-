import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { executeBackgroundTask } from '@/lib/fytro/orchestrator'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    return NextResponse.json({ error: 'CRON_SECRET is not configured.' }, { status: 500 })
  }

  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: 'Supabase service role credentials missing.' }, { status: 500 })
  }

  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  const now = Date.now()
  const dailyCutoff = now - 23 * 60 * 60 * 1000
  const weeklyCutoff = now - 6 * 24 * 60 * 60 * 1000

  const { data: tasks, error } = await supabase
    .from('fytro_tasks')
    .select('*')
    .in('schedule', ['daily', 'weekly'])
    .neq('status', 'running')
    .limit(20)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const dueTasks = (tasks || []).filter((t: any) => {
    if (!t.last_run_at) return true
    const lastRun = new Date(t.last_run_at).getTime()
    return t.schedule === 'weekly' ? lastRun <= weeklyCutoff : lastRun <= dailyCutoff
  }).slice(0, 5)

  const results: Array<{ id: string; status: string }> = []

  for (const task of dueTasks) {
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
        .eq('user_id', task.user_id)
        .eq('enabled', true)

      const { summary, report } = await executeBackgroundTask({
        title: task.title,
        prompt: task.prompt,
        projectContext,
        enabledSkillIds: (skillsRows || []).map((r: any) => r.skill_id),
      })

      const completedAt = new Date().toISOString()
      await supabase
        .from('fytro_tasks')
        .update({
          status: 'completed',
          last_run_at: completedAt,
          result_summary: summary,
          result_report: report,
          updated_at: completedAt,
        })
        .eq('id', task.id)

      await supabase.from('fytro_task_events').insert({
        task_id: task.id,
        user_id: task.user_id,
        event_type: 'completed',
        detail: `Scheduled (${task.schedule}) run: ${summary}`,
      })

      await supabase.from('fytro_activity').insert({
        user_id: task.user_id,
        project_id: task.project_id || null,
        task_id: task.id,
        kind: 'research_completed',
        title: `Scheduled Run: ${task.title}`,
        summary,
      })

      results.push({ id: task.id, status: 'completed' })
    } catch (err: any) {
      results.push({ id: task.id, status: `failed: ${err?.message || 'error'}` })
    }
  }

  return NextResponse.json({ processed: results.length, results })
}
