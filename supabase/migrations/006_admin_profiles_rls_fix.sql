-- ============================================================================
-- Ensure Super Admin & Editor-in-Chief can update any staff row in profiles,
-- manage editorial_board_members, and manage site_settings.
-- Run once in the Supabase SQL Editor (Project -> SQL Editor).
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Super admins update all profiles" ON public.profiles;
CREATE POLICY "Super admins update all profiles" ON public.profiles
  FOR UPDATE USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
