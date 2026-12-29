-- ==============================================================================
-- Migration 087: Fytro Ecosystem Access Permissions (User-Governed Scopes)
-- ==============================================================================

ALTER TABLE public.privacy_settings
  ADD COLUMN IF NOT EXISTS fytro_ecosystem_access JSONB NOT NULL DEFAULT '{
    "readFeed": true,
    "readExplore": true,
    "readNotifications": true,
    "readTodaysThought": true,
    "readCurrentPage": true,
    "readProfile": true,
    "assistProfile": true,
    "assistCreate": true,
    "readDMs": false,
    "assistDMs": false,
    "proactiveSuggestions": true
  }'::jsonb;

-- Backfill new keys for existing rows without overwriting user-saved toggles
UPDATE public.privacy_settings
SET fytro_ecosystem_access =
  '{
    "readFeed": true,
    "readExplore": true,
    "readNotifications": true,
    "readTodaysThought": true,
    "readCurrentPage": true,
    "readProfile": true,
    "assistProfile": true,
    "assistCreate": true,
    "readDMs": false,
    "assistDMs": false,
    "proactiveSuggestions": true
  }'::jsonb || COALESCE(fytro_ecosystem_access, '{}'::jsonb);
