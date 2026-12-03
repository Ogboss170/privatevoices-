-- ============================================================
-- Private Voices — Migration 068: Batch Post View Counts RPC
-- Replaces per-post get_post_view_count N+1 calls on the feed
-- with a single batched query across all feed post IDs.
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_post_view_counts(p_post_ids UUID[])
RETURNS TABLE (post_id UUID, view_count INT)
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT
    p.id AS post_id,
    COUNT(DISTINCT pv.viewer_id)::INT AS view_count
  FROM public.posts p
  LEFT JOIN public.post_views pv
    ON pv.post_id = p.id
    AND pv.viewer_id <> p.author_id
  WHERE p.id = ANY(p_post_ids)
  GROUP BY p.id;
$$;
