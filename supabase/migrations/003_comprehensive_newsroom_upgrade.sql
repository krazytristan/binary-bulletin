-- ============================================================================
-- The Binary Bulletin — Comprehensive Newsroom, Editorial Board & Standards Upgrade
-- Run this script once in the Supabase SQL Editor (Project -> SQL Editor).
-- Idempotent (safe to re-run) and preserves all existing records & media.
-- ============================================================================

-- 1. EXTEND ARTICLES WITH FACT-CHECKING, SPECIAL COVERAGE, & CORRECTION METADATA
ALTER TABLE public.articles
  ADD COLUMN IF NOT EXISTS fact_check_status text NOT NULL DEFAULT 'unverified', -- unverified | in_verification | verified
  ADD COLUMN IF NOT EXISTS fact_check_notes text,
  ADD COLUMN IF NOT EXISTS fact_checked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS fact_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_special_coverage boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS special_coverage_label text,
  ADD COLUMN IF NOT EXISTS pull_quote text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- Ensure all 10 editorial sections exist in categories
INSERT INTO public.categories (name, description, slug, sort_order, is_active)
SELECT v.name, v.description, v.slug, v.sort_order, true
FROM (VALUES
  ('News', 'Accurate, timely, objective reporting', 'news', 1),
  ('Campus News', 'Institutional and student-related developments', 'campus-news', 2),
  ('Features', 'Human-interest and in-depth storytelling', 'features', 3),
  ('Editorial', 'Official position of the publication', 'editorial', 4),
  ('Opinion', 'Individual perspectives and commentary', 'opinion', 5),
  ('Sports', 'Campus sports coverage and achievements', 'sports', 6),
  ('The Binar', 'Student life, culture, and creative content', 'the-binar', 7),
  ('Photojournalism', 'Visual storytelling and documentation', 'photojournalism', 8),
  ('Special Reports', 'Investigative and in-depth reporting', 'special-reports', 9),
  ('Events', 'Verified event coverage and documentation', 'events', 10)
) AS v(name, description, slug, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.categories c WHERE lower(c.name) = lower(v.name)
);

-- 2. EDITORIAL ASSIGNMENTS TABLE
CREATE TABLE IF NOT EXISTS public.editorial_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  topic text NOT NULL,
  objectives text,
  section text NOT NULL DEFAULT 'Campus News',
  writer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  writer_name text,
  editor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  editor_name text,
  article_id uuid REFERENCES public.articles(id) ON DELETE SET NULL,
  deadline timestamptz NOT NULL,
  priority text NOT NULL DEFAULT 'normal', -- low | normal | high | urgent
  status text NOT NULL DEFAULT 'assigned', -- assigned | in_progress | submitted | revision_requested | completed | cancelled
  submission_notes text,
  editor_feedback text,
  submitted_at timestamptz,
  completed_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. EDITORIAL BOARD & CONTRIBUTORS DIRECTORY (VERIFIED APPOINTMENTS ONLY)
CREATE TABLE IF NOT EXISTS public.editorial_board_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  position text NOT NULL, -- Editor-in-Chief, Associate Editor, Managing Editor, News Editor, Features Editor, Sports Editor, Opinion Editor, Literary Editor, Photojournalism Editor, Staff Writers, Photojournalists, Layout Artists, Publication Adviser
  department text DEFAULT 'Editorial Board',
  photo_url text,
  bio text,
  assigned_section text,
  term_label text DEFAULT 'AY 2026–2027',
  sort_order integer NOT NULL DEFAULT 50,
  is_verified boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. PUBLICATION CALENDAR (EDITORIAL PLANNING & DEADLINES)
CREATE TABLE IF NOT EXISTS public.publication_calendar (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  entry_type text NOT NULL DEFAULT 'article_schedule', -- article_schedule | special_report | event_coverage | deadline
  scheduled_date date NOT NULL,
  scheduled_time text,
  section text,
  article_id uuid REFERENCES public.articles(id) ON DELETE SET NULL,
  assignment_id uuid REFERENCES public.editorial_assignments(id) ON DELETE SET NULL,
  lead_name text,
  notes text,
  status text NOT NULL DEFAULT 'planned', -- planned | in_progress | ready | published | completed
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. CORRECTIONS DESK (TRANSPARENT JOURNALISTIC ACCOUNTABILITY)
CREATE TABLE IF NOT EXISTS public.corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid REFERENCES public.articles(id) ON DELETE SET NULL,
  article_title text NOT NULL,
  correction_type text NOT NULL DEFAULT 'clarification', -- factual_error | attribution | typo | clarification | update
  summary text NOT NULL,
  details text NOT NULL,
  reported_by text,
  status text NOT NULL DEFAULT 'published', -- pending | published | dismissed
  published_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_by_name text,
  published_at timestamptz DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. MEDIA DUPLICATE DETECTION & COPYRIGHT ATTRIBUTION
ALTER TABLE public.media
  ADD COLUMN IF NOT EXISTS content_hash text,
  ADD COLUMN IF NOT EXISTS copyright_notice text,
  ADD COLUMN IF NOT EXISTS tags text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS album_name text;

-- 7. ARTICLE REACTIONS & NEWSLETTER SUBSCRIBERS
CREATE TABLE IF NOT EXISTS public.article_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  reaction_type text NOT NULL, -- insightful | informative | inspiring
  session_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(article_id, reaction_type, session_id)
);

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active', -- active | unsubscribed
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. UPDATE SITE SETTINGS DEFAULT BRANDING TO EDITORIAL MAROON PALETTE
UPDATE public.site_settings
SET
  primary_color = COALESCE(NULLIF(primary_color, '#1E3A8A'), '#7A1424'),
  accent_color = COALESCE(NULLIF(accent_color, '#FBBF24'), '#A52A36'),
  secondary_color = COALESCE(NULLIF(secondary_color, '#7F1D1D'), '#20232A')
WHERE id = 'default';

-- 9. ROW LEVEL SECURITY (BACKEND ENFORCEMENT)
ALTER TABLE public.editorial_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.editorial_board_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.publication_calendar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.article_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

-- Editorial Assignments: authenticated staff can read; editorial leaders can insert/delete; assigned writer or leaders can update
DROP POLICY IF EXISTS "Staff read editorial_assignments" ON public.editorial_assignments;
CREATE POLICY "Staff read editorial_assignments" ON public.editorial_assignments
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Leaders manage editorial_assignments" ON public.editorial_assignments;
CREATE POLICY "Leaders manage editorial_assignments" ON public.editorial_assignments
  FOR INSERT WITH CHECK (public.is_editorial_leader());

DROP POLICY IF EXISTS "Staff update editorial_assignments" ON public.editorial_assignments;
CREATE POLICY "Staff update editorial_assignments" ON public.editorial_assignments
  FOR UPDATE USING (
    public.is_editorial_leader() OR writer_id = auth.uid()
  ) WITH CHECK (
    public.is_editorial_leader() OR writer_id = auth.uid()
  );

DROP POLICY IF EXISTS "Leaders delete editorial_assignments" ON public.editorial_assignments;
CREATE POLICY "Leaders delete editorial_assignments" ON public.editorial_assignments
  FOR DELETE USING (public.is_editorial_leader());

-- Editorial Board Members: public can read verified active members; super admins / EIC manage
DROP POLICY IF EXISTS "Public read verified editorial_board_members" ON public.editorial_board_members;
CREATE POLICY "Public read verified editorial_board_members" ON public.editorial_board_members
  FOR SELECT USING ((is_verified = true AND is_active = true) OR auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Admins manage editorial_board_members" ON public.editorial_board_members;
CREATE POLICY "Admins manage editorial_board_members" ON public.editorial_board_members
  FOR ALL USING (public.is_super_admin() OR public.is_editorial_leader())
  WITH CHECK (public.is_super_admin() OR public.is_editorial_leader());

-- Publication Calendar: authenticated staff read; editorial leaders manage
DROP POLICY IF EXISTS "Staff read publication_calendar" ON public.publication_calendar;
CREATE POLICY "Staff read publication_calendar" ON public.publication_calendar
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Leaders manage publication_calendar" ON public.publication_calendar;
CREATE POLICY "Leaders manage publication_calendar" ON public.publication_calendar
  FOR ALL USING (public.is_editorial_leader()) WITH CHECK (public.is_editorial_leader());

-- Corrections: public reads published corrections; public can submit pending correction requests; leaders manage
DROP POLICY IF EXISTS "Public read published corrections" ON public.corrections;
CREATE POLICY "Public read published corrections" ON public.corrections
  FOR SELECT USING (status = 'published' OR auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Public submit correction requests" ON public.corrections;
CREATE POLICY "Public submit correction requests" ON public.corrections
  FOR INSERT WITH CHECK (status = 'pending' OR public.is_editorial_leader());

DROP POLICY IF EXISTS "Leaders manage corrections" ON public.corrections;
CREATE POLICY "Leaders manage corrections" ON public.corrections
  FOR UPDATE USING (public.is_editorial_leader()) WITH CHECK (public.is_editorial_leader());

DROP POLICY IF EXISTS "Leaders delete corrections" ON public.corrections;
CREATE POLICY "Leaders delete corrections" ON public.corrections
  FOR DELETE USING (public.is_super_admin());

-- Article Reactions: public read & insert
DROP POLICY IF EXISTS "Public read article_reactions" ON public.article_reactions;
CREATE POLICY "Public read article_reactions" ON public.article_reactions
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert article_reactions" ON public.article_reactions;
CREATE POLICY "Public insert article_reactions" ON public.article_reactions
  FOR INSERT WITH CHECK (true);

-- Newsletter Subscribers: public insert, leaders read/manage
DROP POLICY IF EXISTS "Public subscribe newsletter" ON public.newsletter_subscribers;
CREATE POLICY "Public subscribe newsletter" ON public.newsletter_subscribers
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Leaders read newsletter_subscribers" ON public.newsletter_subscribers;
CREATE POLICY "Leaders read newsletter_subscribers" ON public.newsletter_subscribers
  FOR SELECT USING (public.is_editorial_leader());
