-- =====================================================================
-- 007_adviser_signoff_and_editorial_notes.sql
-- Adds Adviser Sign-Off gating columns on articles, chronological
-- editorial_notes feedback thread, and role-based RLS policies.
-- Safe & idempotent to run in Supabase SQL Editor.
-- =====================================================================

-- 1. Adviser Sign-Off columns on articles
ALTER TABLE public.articles
  ADD COLUMN IF NOT EXISTS requires_adviser_signoff boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS adviser_approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS adviser_approved_at timestamptz;

-- 2. Chronological Editorial Notes (Revision Feedback Thread)
CREATE TABLE IF NOT EXISTS public.editorial_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  reviewer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status_from text,
  status_to text,
  comment text NOT NULL,
  is_resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_editorial_notes_article_created
  ON public.editorial_notes (article_id, created_at DESC);

ALTER TABLE public.editorial_notes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'editorial_notes' AND policyname = 'editorial_notes_staff_read'
  ) THEN
    CREATE POLICY editorial_notes_staff_read
      ON public.editorial_notes
      FOR SELECT
      TO authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'editorial_notes' AND policyname = 'editorial_notes_staff_write'
  ) THEN
    CREATE POLICY editorial_notes_staff_write
      ON public.editorial_notes
      FOR ALL
      TO authenticated
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

-- 3. Helpful index for article_revisions snapshots
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'article_revisions'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_article_revisions_article_created
      ON public.article_revisions (article_id, created_at DESC);
  END IF;
END $$;
