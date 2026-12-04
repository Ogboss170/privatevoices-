-- ============================================================
-- Private Voices — Migration 069: Video Posts & Storage Bucket
-- ============================================================
-- 1. Ensure posts.video_url exists for native video posts.
-- 2. Expand post-media storage bucket to 100MB and allow mp4/mov/webm.

ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS video_url TEXT;

UPDATE storage.buckets
SET
  file_size_limit = 104857600, -- 100MB
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/quicktime',
    'video/webm'
  ]
WHERE id = 'post-media';
