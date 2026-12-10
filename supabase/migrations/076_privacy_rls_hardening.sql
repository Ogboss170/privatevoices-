-- ==============================================================================
-- Private Voices — Migration 076: Privacy, RLS & Dual-Identity Hardening
-- ==============================================================================

-- ─── 1. MASKED AUTHOR HASH COLUMNS ─────────────────────────────────────────────
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS masked_author_hash TEXT DEFAULT NULL;

ALTER TABLE public.comments
  ADD COLUMN IF NOT EXISTS masked_author_hash TEXT DEFAULT NULL;

CREATE INDEX IF NOT EXISTS posts_masked_author_hash_idx ON public.posts(masked_author_hash);
CREATE INDEX IF NOT EXISTS comments_masked_author_hash_idx ON public.comments(masked_author_hash);

-- ─── 2. DB-LEVEL THREAD IDENTITY LOCK (PREVENT DOUBLE-DIPPING) ────────────────
CREATE OR REPLACE FUNCTION public.enforce_thread_identity_lock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_masked BOOLEAN;
  v_post_author UUID;
  v_post_masked BOOLEAN;
BEGIN
  IF NEW.author_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Check if user already commented on this post
  SELECT is_masked INTO v_existing_masked
  FROM public.comments
  WHERE post_id = NEW.post_id
    AND author_id = NEW.author_id
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_existing_masked IS NOT NULL AND v_existing_masked <> COALESCE(NEW.is_masked, FALSE) THEN
    RAISE EXCEPTION 'Thread identity is locked to your initial mode (Social or Masked) on this post.';
  END IF;

  -- Check if user is the post author
  SELECT author_id, is_masked INTO v_post_author, v_post_masked
  FROM public.posts
  WHERE id = NEW.post_id;

  IF v_post_author = NEW.author_id AND v_post_masked IS NOT NULL AND v_post_masked <> COALESCE(NEW.is_masked, FALSE) THEN
    RAISE EXCEPTION 'Thread identity is locked to your post mode (Social or Masked).';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_thread_identity_lock ON public.comments;
CREATE TRIGGER trg_enforce_thread_identity_lock
  BEFORE INSERT ON public.comments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_thread_identity_lock();

-- ─── 3. WHISPERS RLS & RECIPIENT FILTER ENFORCEMENT ──────────────────────────
ALTER TABLE public.whispers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Recipients can view own whispers" ON public.whispers;
CREATE POLICY "Recipients can view own whispers"
  ON public.whispers FOR SELECT
  TO authenticated
  USING (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "Recipients can update own whispers" ON public.whispers;
CREATE POLICY "Recipients can update own whispers"
  ON public.whispers FOR UPDATE
  TO authenticated
  USING (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "Recipients can delete own whispers" ON public.whispers;
CREATE POLICY "Recipients can delete own whispers"
  ON public.whispers FOR DELETE
  TO authenticated
  USING (auth.uid() = recipient_id);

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

-- Ensure whispers_safe view runs with invoker permissions
ALTER VIEW IF EXISTS public.whispers_safe SET (security_invoker = true);

-- ─── 4. PUBLIC FEEDBACK / BUG REPORTS RLS HARDENING ───────────────────────────
CREATE TABLE IF NOT EXISTS public.bug_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  category TEXT NOT NULL DEFAULT 'bug',
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  platform TEXT DEFAULT 'web',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.bug_reports ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.bug_reports ADD COLUMN IF NOT EXISTS platform TEXT DEFAULT 'web';
ALTER TABLE public.bug_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can submit bug reports" ON public.bug_reports;
CREATE POLICY "Anyone can submit bug reports"
  ON public.bug_reports FOR INSERT
  TO anon, authenticated
  WITH CHECK (char_length(trim(description)) >= 10);

DROP POLICY IF EXISTS "Users can view own bug reports" ON public.bug_reports;
CREATE POLICY "Users can view own bug reports"
  ON public.bug_reports FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- ─── 5. SELF-SERVICE ACCOUNT DELETION RPC (PURGES auth.users) ──────────────────
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  DELETE FROM public.user_push_tokens WHERE user_id = v_uid;
  DELETE FROM public.user_e2ee_keys WHERE user_id = v_uid;
  DELETE FROM public.privacy_settings WHERE user_id = v_uid;
  DELETE FROM public.notifications WHERE recipient_id = v_uid;
  DELETE FROM public.user_blocks WHERE blocker_id = v_uid OR blocked_id = v_uid;
  DELETE FROM public.user_mutes WHERE muter_id = v_uid OR muted_id = v_uid;
  DELETE FROM public.whispers WHERE recipient_id = v_uid;
  DELETE FROM public.comments WHERE author_id = v_uid;
  DELETE FROM public.posts WHERE author_id = v_uid;
  DELETE FROM public.messages WHERE sender_id = v_uid;
  DELETE FROM public.profiles WHERE id = v_uid;
  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
