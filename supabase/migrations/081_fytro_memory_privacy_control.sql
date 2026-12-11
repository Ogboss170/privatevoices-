-- ==============================================================================
-- Private Voices — Migration 081: Fytro Memory Privacy Control in Settings
-- ==============================================================================

ALTER TABLE public.privacy_settings
  ADD COLUMN IF NOT EXISTS fytro_memory_enabled BOOLEAN NOT NULL DEFAULT TRUE;
