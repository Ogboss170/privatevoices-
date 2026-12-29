-- ==============================================================================
-- Migration 085: Enable threaded replies on Today's Thought (prompt_comments)
-- ==============================================================================

ALTER TABLE public.prompt_comments
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.prompt_comments(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_prompt_comments_parent_id
  ON public.prompt_comments(parent_id);
