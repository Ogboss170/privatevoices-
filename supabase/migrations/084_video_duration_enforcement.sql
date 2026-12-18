-- ============================================================
-- Private Voices — Migration 084: Server-Side 60s Video Enforcement
-- ============================================================
-- Prevents bypassing client-side 60s video duration checks via direct
-- Supabase REST/RPC inserts or updates.

CREATE OR REPLACE FUNCTION public.enforce_video_duration_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_trim_start DOUBLE PRECISION;
  v_trim_end   DOUBLE PRECISION;
  v_duration   DOUBLE PRECISION;
  v_effective  DOUBLE PRECISION;
BEGIN
  IF NEW.video_url IS NULL OR NEW.video_meta IS NULL THEN
    RETURN NEW;
  END IF;

  IF (NEW.video_meta ? 'trimStart') AND jsonb_typeof(NEW.video_meta->'trimStart') = 'number' THEN
    v_trim_start := (NEW.video_meta->>'trimStart')::DOUBLE PRECISION;
    IF v_trim_start < 0 THEN
      RAISE EXCEPTION 'Video trimStart cannot be negative.' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF (NEW.video_meta ? 'trimEnd') AND jsonb_typeof(NEW.video_meta->'trimEnd') = 'number' THEN
    v_trim_end := (NEW.video_meta->>'trimEnd')::DOUBLE PRECISION;
  END IF;

  IF v_trim_start IS NOT NULL AND v_trim_end IS NOT NULL THEN
    IF v_trim_end <= v_trim_start THEN
      RAISE EXCEPTION 'Video trimEnd must be greater than trimStart.' USING ERRCODE = '22023';
    END IF;
    v_effective := v_trim_end - v_trim_start;
    IF v_effective > 60.5 THEN
      RAISE EXCEPTION 'Videos can be at most 60 seconds long (got %.2fs).', v_effective USING ERRCODE = '22023';
    END IF;
    RETURN NEW;
  END IF;

  IF (NEW.video_meta ? 'duration') AND jsonb_typeof(NEW.video_meta->'duration') = 'number' THEN
    v_duration := (NEW.video_meta->>'duration')::DOUBLE PRECISION;
    IF v_duration <= 0 OR v_duration > 60.5 THEN
      RAISE EXCEPTION 'Videos can be at most 60 seconds long (got %.2fs).', v_duration USING ERRCODE = '22023';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_video_duration_limit ON public.posts;
CREATE TRIGGER trg_enforce_video_duration_limit
  BEFORE INSERT OR UPDATE OF video_url, video_meta ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_video_duration_limit();
