-- ============================================================
-- Private Voices — Migration 070: Video Quick-Edit Metadata
-- ============================================================
-- Stores lightweight non-destructive video edits (trimStart, trimEnd,
-- muted, aspect, voiceMask, posterUrl) for instant 0ms-wait publishing.

ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS video_meta JSONB;
