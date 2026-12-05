-- ============================================================
-- Private Voices — Migration 073: Fytro Agent Governance & Security
-- ============================================================
-- Adds full tables for profiles, task events, agents, agent runs,
-- tool calls, skills, integrations, permissions, approvals,
-- schedules, usage tracking, and memory provenance.

-- 1. Extend fytro_memories with provenance, confidence & retention
ALTER TABLE public.fytro_memories
  ADD COLUMN IF NOT EXISTS provenance TEXT DEFAULT 'user_explicit',
  ADD COLUMN IF NOT EXISTS confidence FLOAT DEFAULT 1.0,
  ADD COLUMN IF NOT EXISTS retention_policy TEXT DEFAULT 'until_deleted';

-- 2. User AI Preferences
CREATE TABLE IF NOT EXISTS public.fytro_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  default_intelligence_mode TEXT NOT NULL DEFAULT 'quick',
  default_voice TEXT NOT NULL DEFAULT 'serene',
  autonomy_level INT NOT NULL DEFAULT 1, -- 1 = independent Level 1 only
  allow_memory_extraction BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fytro_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own fytro_profiles" ON public.fytro_profiles;
CREATE POLICY "Users manage own fytro_profiles" ON public.fytro_profiles
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 3. Task History Events
CREATE TABLE IF NOT EXISTS public.fytro_task_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.fytro_tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fytro_task_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own fytro_task_events" ON public.fytro_task_events;
CREATE POLICY "Users manage own fytro_task_events" ON public.fytro_task_events
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 4. Specialist Agent Definitions (system catalog, read-only for authenticated users)
CREATE TABLE IF NOT EXISTS public.fytro_agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  responsibility TEXT NOT NULL,
  permitted_tools TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  max_steps INT NOT NULL DEFAULT 4,
  risk_level INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fytro_agents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated users read fytro_agents" ON public.fytro_agents;
CREATE POLICY "Authenticated users read fytro_agents" ON public.fytro_agents
  FOR SELECT TO authenticated USING (true);

-- 5. Agent Execution Records
CREATE TABLE IF NOT EXISTS public.fytro_agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agent_id TEXT NOT NULL,
  request_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running', -- 'running' | 'completed' | 'failed'
  tokens_used INT NOT NULL DEFAULT 0,
  evaluation_passed BOOLEAN,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
ALTER TABLE public.fytro_agent_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own fytro_agent_runs" ON public.fytro_agent_runs;
CREATE POLICY "Users manage own fytro_agent_runs" ON public.fytro_agent_runs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 6. Tool Execution Audit Records
CREATE TABLE IF NOT EXISTS public.fytro_tool_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agent_id TEXT,
  tool_name TEXT NOT NULL,
  risk_level INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'executed', -- 'executed' | 'blocked_approval' | 'denied' | 'failed'
  approved_by_user BOOLEAN NOT NULL DEFAULT false,
  arguments_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fytro_tool_calls ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own fytro_tool_calls" ON public.fytro_tool_calls;
CREATE POLICY "Users manage own fytro_tool_calls" ON public.fytro_tool_calls
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 7. Connected External Integrations (encrypted credentials only)
CREATE TABLE IF NOT EXISTS public.fytro_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'disconnected',
  scopes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  encrypted_token TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, provider)
);
ALTER TABLE public.fytro_integrations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own fytro_integrations" ON public.fytro_integrations;
CREATE POLICY "Users manage own fytro_integrations" ON public.fytro_integrations
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 8. User Agent & Tool Authorizations
CREATE TABLE IF NOT EXISTS public.fytro_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL, -- 'agent' | 'tool'
  target_id TEXT NOT NULL,
  allowed BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, target_type, target_id)
);
ALTER TABLE public.fytro_permissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own fytro_permissions" ON public.fytro_permissions;
CREATE POLICY "Users manage own fytro_permissions" ON public.fytro_permissions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 9. Pending Level 2 & Level 3 Action Approvals
CREATE TABLE IF NOT EXISTS public.fytro_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agent_id TEXT,
  tool_name TEXT NOT NULL,
  risk_level INT NOT NULL DEFAULT 2,
  action_summary TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'approved' | 'rejected'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);
ALTER TABLE public.fytro_approvals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own fytro_approvals" ON public.fytro_approvals;
CREATE POLICY "Users manage own fytro_approvals" ON public.fytro_approvals
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 10. Recurring Schedules
CREATE TABLE IF NOT EXISTS public.fytro_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  task_id UUID REFERENCES public.fytro_tasks(id) ON DELETE CASCADE,
  cadence TEXT NOT NULL DEFAULT 'weekly', -- 'daily' | 'weekly'
  enabled BOOLEAN NOT NULL DEFAULT true,
  next_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fytro_schedules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own fytro_schedules" ON public.fytro_schedules;
CREATE POLICY "Users manage own fytro_schedules" ON public.fytro_schedules
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 11. Token & API Usage Consumption
CREATE TABLE IF NOT EXISTS public.fytro_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'groq',
  model TEXT NOT NULL,
  tokens_total INT NOT NULL DEFAULT 0,
  request_count INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fytro_usage ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own fytro_usage" ON public.fytro_usage;
CREATE POLICY "Users manage own fytro_usage" ON public.fytro_usage
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Seed the 8 Specialist Agents
INSERT INTO public.fytro_agents (id, name, responsibility, permitted_tools, max_steps, risk_level) VALUES
  ('researcher', 'Researcher', 'Internet research and source verification', ARRAY['web_search', 'web_extract', 'file_read', 'file_create'], 4, 1),
  ('analyst', 'Analyst', 'Data analysis and comparisons', ARRAY['file_read', 'file_create', 'web_search'], 4, 1),
  ('developer', 'Developer', 'Code generation and debugging', ARRAY['file_read', 'file_create', 'code_execute'], 5, 1),
  ('writer', 'Writer', 'Documents and written content', ARRAY['file_read', 'file_create', 'email_draft'], 3, 1),
  ('creative', 'Creative', 'Ideas and visual creation', ARRAY['image_generate', 'file_create'], 3, 1),
  ('planner', 'Planner', 'Strategy and project management', ARRAY['task_create', 'task_update', 'file_create'], 4, 1),
  ('tutor', 'Tutor', 'Teaching and learning', ARRAY['web_search', 'file_read'], 3, 1),
  ('productivity', 'Productivity', 'Tasks and scheduling', ARRAY['task_create', 'task_update', 'calendar_create', 'notification_send'], 4, 2)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  responsibility = EXCLUDED.responsibility,
  permitted_tools = EXCLUDED.permitted_tools,
  max_steps = EXCLUDED.max_steps,
  risk_level = EXCLUDED.risk_level;

CREATE INDEX IF NOT EXISTS idx_fytro_approvals_user ON public.fytro_approvals(user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fytro_tool_calls_user ON public.fytro_tool_calls(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fytro_usage_user ON public.fytro_usage(user_id, created_at DESC);
