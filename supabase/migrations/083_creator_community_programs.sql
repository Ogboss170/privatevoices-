-- ==============================================================================
-- Private Voices — Migration 083: Creator & Community Programs
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.creator_programs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          TEXT UNIQUE NOT NULL,
  title         TEXT NOT NULL,
  description   TEXT NOT NULL,
  benefits      TEXT[] NOT NULL DEFAULT '{}',
  min_posts     INTEGER NOT NULL DEFAULT 3,
  min_followers INTEGER NOT NULL DEFAULT 0,
  badge_slug    TEXT DEFAULT 'community_ambassador',
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.creator_programs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read active creator programs" ON public.creator_programs;
CREATE POLICY "Anyone can read active creator programs"
  ON public.creator_programs FOR SELECT
  USING (is_active = TRUE);

CREATE TABLE IF NOT EXISTS public.program_applications (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id    UUID NOT NULL REFERENCES public.creator_programs(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pitch         TEXT NOT NULL,
  portfolio_url TEXT DEFAULT NULL,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by   UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at   TIMESTAMPTZ DEFAULT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT uq_program_application_user UNIQUE (program_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_program_applications_user ON public.program_applications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_program_applications_status ON public.program_applications(status, created_at DESC);

ALTER TABLE public.program_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own program applications" ON public.program_applications;
CREATE POLICY "Users read own program applications"
  ON public.program_applications FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = TRUE)
  );

DROP POLICY IF EXISTS "Users submit own program applications" ON public.program_applications;
CREATE POLICY "Users submit own program applications"
  ON public.program_applications FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins update program applications" ON public.program_applications;
CREATE POLICY "Admins update program applications"
  ON public.program_applications FOR UPDATE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = TRUE));

-- Seed flagship Creator & Community Programs (idempotent)
INSERT INTO public.creator_programs (slug, title, description, benefits, min_posts, min_followers, badge_slug)
VALUES
  (
    'creator-partner',
    'Creator Partner Program',
    'For thoughtful writers, storytellers, and video creators building consistent conversations on Private Voices.',
    ARRAY['Creator Partner badge', 'Priority placement in Explore', 'Early access to Fytro creator tools'],
    5,
    10,
    'creator_partner'
  ),
  (
    'community-builder',
    'Community Builder Program',
    'Support for founders and moderators growing healthy, high-trust topic communities and live Spaces.',
    ARRAY['Community Ambassador badge', 'Featured community spotlight', 'Custom community event support'],
    3,
    0,
    'community_ambassador'
  ),
  (
    'campus-voice-lead',
    'Campus & Local Voice Lead',
    'Lead safe, authentic discussions and anonymous Q&A circles across universities and local communities.',
    ARRAY['Campus Lead recognition', 'Direct moderation escalation channel', 'Beta feature previews'],
    2,
    0,
    'early_supporter'
  )
ON CONFLICT (slug) DO NOTHING;

-- Admin RPC to approve or reject program applications
CREATE OR REPLACE FUNCTION public.review_program_application(
  p_application_id UUID,
  p_decision TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_app public.program_applications%ROWTYPE;
BEGIN
  SELECT COALESCE(is_admin, FALSE) INTO v_is_admin
  FROM public.profiles WHERE id = v_admin_id;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Unauthorized: admin privileges required';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision';
  END IF;

  SELECT * INTO v_app FROM public.program_applications WHERE id = p_application_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found';
  END IF;

  UPDATE public.program_applications
  SET status = p_decision,
      reviewed_by = v_admin_id,
      reviewed_at = timezone('utc'::text, now())
  WHERE id = p_application_id;

  RETURN jsonb_build_object(
    'application_id', p_application_id,
    'user_id', v_app.user_id,
    'status', p_decision
  );
END;
$$;
