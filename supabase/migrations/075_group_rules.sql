-- ==============================================================================
-- Migration 075: Group Chat Rules
-- Adds editable JSONB rules to multi-party group conversations and allows
-- group admins to update them.
-- ==============================================================================

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS rules JSONB NOT NULL DEFAULT '[
    {"id": 1, "title": "Be Respectful", "desc": "Treat all group members with kindness and respect."},
    {"id": 2, "title": "Protect Privacy", "desc": "Keep shared voices, media, and conversations inside this group."}
  ]'::jsonb;

DROP POLICY IF EXISTS "Group admins can update group rules" ON public.conversations;
CREATE POLICY "Group admins can update group rules"
  ON public.conversations FOR UPDATE
  TO authenticated
  USING (
    is_group = true AND EXISTS (
      SELECT 1 FROM public.conversation_members cm
      WHERE cm.conversation_id = conversations.id
        AND cm.user_id = auth.uid()
        AND cm.role = 'admin'
    )
  )
  WITH CHECK (
    is_group = true AND EXISTS (
      SELECT 1 FROM public.conversation_members cm
      WHERE cm.conversation_id = conversations.id
        AND cm.user_id = auth.uid()
        AND cm.role = 'admin'
    )
  );
