-- ==============================================================================
-- Private Voices — Migration 079: Anonymous-Message Permission System
-- ==============================================================================

ALTER TABLE public.privacy_settings
  ADD COLUMN IF NOT EXISTS whisper_allow_non_members BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS whisper_require_moderation BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS whisper_blocked_words TEXT[] NOT NULL DEFAULT '{}'::TEXT[];

ALTER TABLE public.whispers
  ADD COLUMN IF NOT EXISTS is_approved BOOLEAN NOT NULL DEFAULT TRUE;

DROP VIEW IF EXISTS public.whispers_safe;
CREATE VIEW public.whispers_safe
WITH (security_invoker = true) AS
  SELECT
    id,
    recipient_id,
    content,
    reply_content,
    replied_at,
    is_read,
    created_at,
    updated_at,
    is_approved
  FROM public.whispers;

-- Enforce whisper_visibility + whisper_allow_non_members in RLS
DROP POLICY IF EXISTS "Anyone can send whispers respecting recipient privacy" ON public.whispers;
CREATE POLICY "Anyone can send whispers respecting recipient privacy"
  ON public.whispers FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    recipient_id IS NOT NULL
    AND char_length(trim(content)) > 0
    AND NOT EXISTS (
      SELECT 1 FROM public.user_blocks ub
      WHERE ub.blocker_id = recipient_id
        AND auth.uid() IS NOT NULL
        AND ub.blocked_id = auth.uid()
    )
    AND (
      COALESCE(
        (SELECT ps.whisper_allow_non_members FROM public.privacy_settings ps WHERE ps.user_id = recipient_id LIMIT 1),
        TRUE
      ) = TRUE
      OR auth.uid() IS NOT NULL
    )
    AND (
      COALESCE(
        (SELECT ps.whisper_visibility FROM public.privacy_settings ps WHERE ps.user_id = recipient_id LIMIT 1),
        'anyone'
      ) = 'anyone'
      OR (
        (SELECT ps.whisper_visibility FROM public.privacy_settings ps WHERE ps.user_id = recipient_id LIMIT 1) = 'followers'
        AND auth.uid() IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.follows f
          WHERE f.follower_id = auth.uid() AND f.following_id = recipient_id
        )
      )
    )
  );
