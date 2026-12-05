-- ============================================================
-- Private Voices — Migration 074: Phase 5 Fytro Ecosystem
-- ============================================================
-- Adds personalized AI profile preferences, custom agents,
-- user-created skills, shared workflows, and advanced
-- autonomous task management fields.

-- 1. Personalized AI Experiences (extend fytro_profiles)
ALTER TABLE public.fytro_profiles
  ADD COLUMN IF NOT EXISTS response_style TEXT NOT NULL DEFAULT 'balanced',
  ADD COLUMN IF NOT EXISTS tone_preference TEXT NOT NULL DEFAULT 'warm',
  ADD COLUMN IF NOT EXISTS proactive_cadence TEXT NOT NULL DEFAULT 'daily',
  ADD COLUMN IF NOT EXISTS working_methods TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS auto_briefing_enabled BOOLEAN NOT NULL DEFAULT true;

-- 2. Custom Agents (user-created specialist agents)
CREATE TABLE IF NOT EXISTS public.fytro_custom_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  instructions TEXT NOT NULL,
  permitted_tools TEXT[] NOT NULL DEFAULT ARRAY['web_search', 'file_read']::TEXT[],
  max_steps INT NOT NULL DEFAULT 4,
  risk_level INT NOT NULL DEFAULT 1,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fytro_custom_agents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own fytro_custom_agents" ON public.fytro_custom_agents;
CREATE POLICY "Users manage own fytro_custom_agents" ON public.fytro_custom_agents
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 3. User-Created Skills
CREATE TABLE IF NOT EXISTS public.fytro_custom_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'custom',
  description TEXT NOT NULL,
  instructions TEXT NOT NULL,
  permissions TEXT[] NOT NULL DEFAULT ARRAY['read_context']::TEXT[],
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fytro_custom_skills ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own fytro_custom_skills" ON public.fytro_custom_skills;
CREATE POLICY "Users manage own fytro_custom_skills" ON public.fytro_custom_skills
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 4. Shared Workflows
CREATE TABLE IF NOT EXISTS public.fytro_workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  visibility TEXT NOT NULL DEFAULT 'private', -- 'private' | 'shared'
  clone_count INT NOT NULL DEFAULT 0,
  source_workflow_id UUID REFERENCES public.fytro_workflows(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fytro_workflows ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own fytro_workflows" ON public.fytro_workflows;
CREATE POLICY "Users manage own fytro_workflows" ON public.fytro_workflows
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Authenticated users read shared fytro_workflows" ON public.fytro_workflows;
CREATE POLICY "Authenticated users read shared fytro_workflows" ON public.fytro_workflows
  FOR SELECT TO authenticated USING (visibility = 'shared');

-- 5. Advanced Autonomous Task Management (extend fytro_tasks)
ALTER TABLE public.fytro_tasks
  ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS parent_task_id UUID REFERENCES public.fytro_tasks(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS depends_on_task_id UUID REFERENCES public.fytro_tasks(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_agent_id TEXT DEFAULT 'planner',
  ADD COLUMN IF NOT EXISTS max_retries INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS retry_count INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_run_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS subtasks JSONB NOT NULL DEFAULT '[]'::jsonb;
