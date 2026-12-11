-- ==============================================================================
-- Private Voices — Migration 082: Advanced Trust & Verification System
-- ==============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS verification_tier TEXT NOT NULL DEFAULT 'none'
    CHECK (verification_tier IN ('none', 'identity', 'creator', 'organization')),
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'none'
    CHECK (verification_status IN ('none', 'pending', 'approved', 'rejected'));

CREATE TABLE IF NOT EXISTS public.verification_requests (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tier           TEXT NOT NULL CHECK (tier IN ('identity', 'creator', 'organization')),
  full_name      TEXT NOT NULL,
  website_domain TEXT DEFAULT NULL,
  evidence_note  TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewer_note  TEXT DEFAULT NULL,
  reviewed_by    UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at    TIMESTAMPTZ DEFAULT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_verification_requests_user ON public.verification_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_verification_requests_status ON public.verification_requests(status, created_at DESC);

ALTER TABLE public.verification_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own verification requests" ON public.verification_requests;
CREATE POLICY "Users read own verification requests"
  ON public.verification_requests FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = TRUE)
  );

DROP POLICY IF EXISTS "Users create own verification requests" ON public.verification_requests;
CREATE POLICY "Users create own verification requests"
  ON public.verification_requests FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins update verification requests" ON public.verification_requests;
CREATE POLICY "Admins update verification requests"
  ON public.verification_requests FOR UPDATE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = TRUE));

-- Admin RPC to approve or reject a verification request atomically
CREATE OR REPLACE FUNCTION public.review_verification_request(
  p_request_id UUID,
  p_decision TEXT,
  p_reviewer_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_is_admin BOOLEAN := FALSE;
  v_req public.verification_requests%ROWTYPE;
BEGIN
  SELECT COALESCE(is_admin, FALSE) INTO v_is_admin
  FROM public.profiles WHERE id = v_admin_id;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Unauthorized: admin privileges required';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision: must be approved or rejected';
  END IF;

  SELECT * INTO v_req FROM public.verification_requests WHERE id = p_request_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Verification request not found';
  END IF;

  UPDATE public.verification_requests
  SET status = p_decision,
      reviewer_note = COALESCE(p_reviewer_note, reviewer_note),
      reviewed_by = v_admin_id,
      reviewed_at = timezone('utc'::text, now())
  WHERE id = p_request_id;

  IF p_decision = 'approved' THEN
    UPDATE public.profiles
    SET is_verified = TRUE,
        verification_tier = v_req.tier,
        verification_status = 'approved'
    WHERE id = v_req.user_id;
  ELSE
    UPDATE public.profiles
    SET verification_status = 'rejected'
    WHERE id = v_req.user_id;
  END IF;

  RETURN jsonb_build_object(
    'request_id', p_request_id,
    'user_id', v_req.user_id,
    'status', p_decision,
    'tier', v_req.tier
  );
END;
$$;
