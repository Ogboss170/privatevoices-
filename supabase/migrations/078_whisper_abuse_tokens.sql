-- ==============================================================================
-- Private Voices — Migration 078: Internal Whisper Abuse-Prevention Token
-- ==============================================================================

ALTER TABLE public.whispers
  ADD COLUMN IF NOT EXISTS abuse_token_hash TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS is_approved BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS whispers_abuse_token_hash_idx ON public.whispers(abuse_token_hash);

-- Ensure whispers_safe never exposes abuse_token_hash to recipients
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
