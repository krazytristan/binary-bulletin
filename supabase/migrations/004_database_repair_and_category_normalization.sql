-- ============================================================================
-- The Binary Bulletin — Database Audit Repair & Category Normalization
-- Safe, idempotent migration. Preserves all existing articles, categories,
-- authors, images, dates, and revision histories.
-- Run once in the Supabase SQL Editor (Project -> SQL Editor).
-- ============================================================================

-- 1. BACKFILL SLUGS FOR LEGACY CATEGORIES WITHOUT OVERWRITING EXISTING SLUGS
UPDATE public.categories
SET slug = lower(regexp_replace(trim(name), '[^a-zA-Z0-9]+', '-', 'g'))
WHERE slug IS NULL OR trim(slug) = '';

-- 2. ENSURE LITERARY CATEGORY IS ACTIVE, PROPERLY SLUGGED & ORDERED
INSERT INTO public.categories (name, description, slug, sort_order, is_active, allow_comments)
SELECT 'Literary', 'Campus poetry, prose, essays, and creative writing', 'literary', 5, true, true
WHERE NOT EXISTS (
  SELECT 1 FROM public.categories WHERE lower(name) = 'literary' OR lower(slug) = 'literary'
);

UPDATE public.categories
SET
  is_active = true,
  slug = 'literary',
  allow_comments = COALESCE(allow_comments, true),
  sort_order = CASE WHEN COALESCE(sort_order, 0) = 0 THEN 5 ELSE sort_order END
WHERE lower(name) = 'literary' OR lower(slug) = 'literary';

-- 3. NORMALIZE LEGACY LITERARY CATEGORY ALIASES ON ARTICLES WITHOUT DATA LOSS
UPDATE public.articles
SET category = 'Literary'
WHERE lower(trim(COALESCE(category, ''))) IN (
  'literature',
  'literary arts',
  'creative writing',
  'poetry',
  'prose'
);

-- 4. LINK ARTICLES.CATEGORY_ID TO MATCHING CATEGORIES.ID
UPDATE public.articles a
SET category_id = c.id
FROM public.categories c
WHERE a.category_id IS NULL
  AND lower(trim(COALESCE(a.category, ''))) = lower(trim(c.name));

-- 5. BACKFILL SEO SLUGS FOR ARTICLES WHERE SLUG IS NULL OR EMPTY
UPDATE public.articles
SET slug = trim(both '-' from lower(regexp_replace(trim(title), '[^a-zA-Z0-9]+', '-', 'g')))
           || '-' || left(id::text, 6)
WHERE (slug IS NULL OR trim(slug) = '')
  AND title IS NOT NULL
  AND trim(title) <> '';
