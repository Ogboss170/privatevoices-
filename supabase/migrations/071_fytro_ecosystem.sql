-- ============================================================
-- Private Voices — Migration 071: Fytro Personal Intelligence Ecosystem
-- ============================================================
-- Adds Fytro Projects, Background Tasks, Proactive Activity feed,
-- and Permission-Controlled Skills Library (strictly RLS-protected).

-- 1. Fytro Projects (persistent multi-stage workspaces)
CREATE TABLE IF NOT EXISTS public.fytro_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  goal TEXT NOT NULL DEFAULT '',
  domain TEXT NOT NULL DEFAULT 'general',
  current_stage TEXT NOT NULL DEFAULT 'discovery',
  stages JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.fytro_projects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own fytro_projects" ON public.fytro_projects;
CREATE POLICY "Users manage own fytro_projects"
  ON public.fytro_projects FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 2. Fytro Background Tasks (user-authorized scheduled & one-off assignments)
CREATE TABLE IF NOT EXISTS public.fytro_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.fytro_projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  prompt TEXT NOT NULL,
  schedule TEXT NOT NULL DEFAULT 'once', -- 'once' | 'daily' | 'weekly'
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'running' | 'completed' | 'failed' | 'paused'
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  result_summary TEXT,
  result_report TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.fytro_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own fytro_tasks" ON public.fytro_tasks;
CREATE POLICY "Users manage own fytro_tasks"
  ON public.fytro_tasks FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 3. Fytro Background Activity (proactive updates & completed deliverables)
CREATE TABLE IF NOT EXISTS public.fytro_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.fytro_projects(id) ON DELETE CASCADE,
  task_id UUID REFERENCES public.fytro_tasks(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'research_completed',
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.fytro_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own fytro_activity" ON public.fytro_activity;
CREATE POLICY "Users manage own fytro_activity"
  ON public.fytro_activity FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 4. Fytro User Skills (permission-controlled specialist skills)
CREATE TABLE IF NOT EXISTS public.fytro_user_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  granted_permissions TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  installed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, skill_id)
);

ALTER TABLE public.fytro_user_skills ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own fytro_user_skills" ON public.fytro_user_skills;
CREATE POLICY "Users manage own fytro_user_skills"
  ON public.fytro_user_skills FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_fytro_projects_user ON public.fytro_projects(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_fytro_tasks_user ON public.fytro_tasks(user_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_fytro_activity_user ON public.fytro_activity(user_id, is_read, created_at DESC);
