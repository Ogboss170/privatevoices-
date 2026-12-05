-- ============================================================
-- Private Voices — Migration 072: pgvector, Docs Storage & Realtime
-- ============================================================

-- 1. Enable pgvector for semantic memory retrieval
CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE public.fytro_memories
  ADD COLUMN IF NOT EXISTS embedding vector(1536);

CREATE OR REPLACE FUNCTION public.match_fytro_memories(
  query_embedding vector(1536),
  match_user_id UUID,
  match_count INT DEFAULT 6,
  match_threshold FLOAT DEFAULT 0.45
)
RETURNS TABLE (
  id UUID,
  category TEXT,
  memory_text TEXT,
  similarity FLOAT
)
LANGUAGE sql STABLE
AS $$
  SELECT
    m.id,
    m.category,
    m.memory_text,
    1 - (m.embedding <=> query_embedding) AS similarity
  FROM public.fytro_memories m
  WHERE m.user_id = match_user_id
    AND m.embedding IS NOT NULL
    AND 1 - (m.embedding <=> query_embedding) > match_threshold
  ORDER BY m.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- 2. Private storage bucket for Fytro user documents & prepared reports
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('fytro-docs', 'fytro-docs', false, 52428800) -- 50MB private bucket
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Users manage own fytro docs" ON storage.objects;
CREATE POLICY "Users manage own fytro docs"
  ON storage.objects FOR ALL
  TO authenticated
  USING (bucket_id = 'fytro-docs' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'fytro-docs' AND (storage.foldername(name))[1] = auth.uid()::text);

-- 3. Enable Supabase Realtime for proactive background task & activity updates
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.fytro_tasks;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.fytro_activity;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
