-- ==============================================================================
-- Private Voices — Migration 080: Community Identity Controls & Core Topics
-- ==============================================================================

ALTER TABLE public.communities
  ADD COLUMN IF NOT EXISTS allow_masked_posts BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS require_post_approval BOOLEAN NOT NULL DEFAULT FALSE;

-- Seed core flagship topic communities (idempotent; requires at least one profile as creator_id)
DO $$
DECLARE
  v_creator_id UUID;
BEGIN
  SELECT id INTO v_creator_id
  FROM public.profiles
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_creator_id IS NOT NULL THEN
    INSERT INTO public.communities (name, slug, description, category, creator_id, allow_masked_posts)
    VALUES
      ('Relationships', 'relationships', 'Candid conversations on love, friendships, boundaries, and connection — openly or masked.', 'Relationships', v_creator_id, TRUE),
      ('Technology', 'technology', 'AI, software engineering, cybersecurity, and building the future.', 'Technology', v_creator_id, TRUE),
      ('Education', 'education', 'Learning, study tips, campus life, and academic growth.', 'Education', v_creator_id, TRUE),
      ('Entrepreneurship', 'entrepreneurship', 'Founders, startups, side projects, failures, and honest lessons.', 'Entrepreneurship', v_creator_id, TRUE),
      ('Personal Development', 'personal-development', 'Habits, mindset, emotional clarity, and intentional living.', 'Personal Development', v_creator_id, TRUE),
      ('Entertainment', 'entertainment', 'Movies, music, gaming, culture, and creative stories.', 'Entertainment', v_creator_id, TRUE),
      ('Career Discussions', 'career-discussions', 'Workplaces, salaries, career pivots, and honest advice — openly or masked.', 'Career Discussions', v_creator_id, TRUE),
      ('Life Experiences', 'life-experiences', 'Real stories, reflections, and everyday human moments.', 'Life Experiences', v_creator_id, TRUE)
    ON CONFLICT (slug) DO NOTHING;
  END IF;
END $$;
