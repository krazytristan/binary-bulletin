-- ============================================================================
-- Promote trstnjorge@gmail.com to Super Admin (Full System & Editorial Access)
-- Run this in your Supabase SQL Editor (Project -> SQL Editor).
-- ============================================================================

UPDATE public.profiles
SET
  role = 'Super Admin',
  is_active = true,
  updated_at = now()
WHERE lower(email) = 'trstnjorge@gmail.com';
