-- ==============================================================================
-- Migration 088: Extend Fytro Ecosystem Access with Profile, Create & DM scopes
-- ==============================================================================

ALTER TABLE public.privacy_settings
  ALTER COLUMN fytro_ecosystem_access SET DEFAULT '{
    "readFeed": true,
    "readExplore": true,
    "readNotifications": true,
    "readTodaysThought": true,
    "readCurrentPage": true,
    "proactiveSuggestions": true,
    "readProfile": true,
    "assistCreate": true,
    "readDm": false
  }'::jsonb;
