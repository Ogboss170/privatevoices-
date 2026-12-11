-- ==============================================================================
-- Private Voices — Migration 080: Community Identity Controls & Core Topics
-- ==============================================================================

ALTER TABLE public.communities
  ADD COLUMN IF NOT EXISTS allow_masked_posts BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS require_post_approval BOOLEAN NOT NULL DEFAULT FALSE;

-- Seed core flagship topic communities (idempotent)
INSERT INTO public.communities (name, slug, description, category, privacy, broadcast_mode, allow_masked_posts)
VALUES
  ('Relationships', 'relationships', 'Candid conversations on love, friendships, boundaries, and connection — openly or masked.', 'Relationships', 'public', FALSE, TRUE),
  ('Technology', 'technology', 'AI, software engineering, cybersecurity, and building the future.', 'Technology', 'public', FALSE, TRUE),
  ('Education', 'education', 'Learning, study tips, campus life, and academic growth.', 'Education', 'public', FALSE, TRUE),
  ('Entrepreneurship', 'entrepreneurship', 'Founders, startups, side projects, failures, and honest lessons.', 'Entrepreneurship', 'public', FALSE, TRUE),
  ('Personal Development', 'personal-development', 'Habits, mindset, emotional clarity, and intentional living.', 'Personal Development', 'public', FALSE, TRUE),
  ('Entertainment', 'entertainment', 'Movies, music, gaming, culture, and creative stories.', 'Entertainment', 'public', FALSE, TRUE),
  ('Career Discussions', 'career-discussions', 'Workplaces, salaries, career pivots, and honest advice — openly or masked.', 'Career Discussions', 'public', FALSE, TRUE),
  ('Life Experiences', 'life-experiences', 'Real stories, reflections, and everyday human moments.', 'Life Experiences', 'public', FALSE, TRUE)
ON CONFLICT (slug) DO NOTHING;
