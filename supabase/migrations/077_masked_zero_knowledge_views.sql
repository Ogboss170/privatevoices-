-- ==============================================================================
-- Private Voices — Migration 077: Zero-Knowledge Masked Views & Token Table
-- ==============================================================================

-- ─── 1. DECOUPLED MASKED AUTHOR TOKENS TABLE (SERVICE-ROLE ONLY) ──────────────
CREATE TABLE IF NOT EXISTS public.masked_author_tokens (
  masked_author_hash TEXT PRIMARY KEY,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.masked_author_tokens ENABLE ROW LEVEL SECURITY;
-- Intentionally NO client policies on masked_author_tokens:
-- Regular authenticated/anon clients cannot query this table; only service_role / SECURITY DEFINER functions can.

-- ─── 2. AUTO-POPULATE SALTED MASKED AUTHOR HASH ON INSERT ──────────────────────
CREATE OR REPLACE FUNCTION public.populate_masked_author_hash()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
BEGIN
  IF COALESCE(NEW.is_masked, FALSE) = TRUE AND NEW.author_id IS NOT NULL THEN
    v_hash := encode(digest(NEW.author_id::text || '::pv-mask-salt-v1', 'sha256'), 'hex');
    NEW.masked_author_hash := v_hash;

    INSERT INTO public.masked_author_tokens (masked_author_hash, author_id)
    VALUES (v_hash, NEW.author_id)
    ON CONFLICT (masked_author_hash) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_posts_masked_hash ON public.posts;
CREATE TRIGGER trg_posts_masked_hash
  BEFORE INSERT ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.populate_masked_author_hash();

DROP TRIGGER IF EXISTS trg_comments_masked_hash ON public.comments;
CREATE TRIGGER trg_comments_masked_hash
  BEFORE INSERT ON public.comments
  FOR EACH ROW
  EXECUTE FUNCTION public.populate_masked_author_hash();

-- ─── 3. SAFE PUBLIC VIEWS THAT NEVER EXPOSE author_id ON MASKED ROWS ──────────
DROP VIEW IF EXISTS public.posts_public;
CREATE VIEW public.posts_public
WITH (security_invoker = true) AS
  SELECT
    id,
    CASE WHEN COALESCE(is_masked, FALSE) THEN NULL ELSE author_id END AS author_id,
    content,
    image_urls,
    video_url,
    video_meta,
    community_id,
    is_masked,
    masked_persona,
    masked_author_hash,
    location_name,
    location_city,
    location_country,
    created_at,
    updated_at
  FROM public.posts;

DROP VIEW IF EXISTS public.comments_public;
CREATE VIEW public.comments_public
WITH (security_invoker = true) AS
  SELECT
    id,
    post_id,
    parent_id,
    CASE WHEN COALESCE(is_masked, FALSE) THEN NULL ELSE author_id END AS author_id,
    content,
    is_masked,
    masked_persona,
    masked_author_hash,
    created_at,
    updated_at
  FROM public.comments;
