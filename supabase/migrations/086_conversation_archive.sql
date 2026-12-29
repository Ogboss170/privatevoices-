-- ==============================================================================
-- Migration 086: Per-user conversation archiving (1-on-1 DMs and Group DMs)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.conversation_archives (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, conversation_id)
);

CREATE INDEX IF NOT EXISTS idx_conversation_archives_user
  ON public.conversation_archives(user_id);

ALTER TABLE public.conversation_archives ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own archived conversations" ON public.conversation_archives;
CREATE POLICY "Users can view their own archived conversations"
  ON public.conversation_archives FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can archive their own conversations" ON public.conversation_archives;
CREATE POLICY "Users can archive their own conversations"
  ON public.conversation_archives FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can unarchive their own conversations" ON public.conversation_archives;
CREATE POLICY "Users can unarchive their own conversations"
  ON public.conversation_archives FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
