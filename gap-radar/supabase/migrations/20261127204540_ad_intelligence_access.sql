ALTER TABLE public.niche_trends ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertiser_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_scrape_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Signed-in users can read shared ad library records"
  ON public.ad_creatives FOR SELECT TO authenticated
  USING (
    run_id IS NULL AND library_id IS NOT NULL
    AND (SELECT auth.jwt() ->> 'is_anonymous') IS DISTINCT FROM 'true'
  );

CREATE POLICY "Signed-in users can read ad trends"
  ON public.niche_trends FOR SELECT TO authenticated
  USING ((SELECT auth.jwt() ->> 'is_anonymous') IS DISTINCT FROM 'true');

CREATE POLICY "Signed-in users can read advertiser profiles"
  ON public.advertiser_profiles FOR SELECT TO authenticated
  USING ((SELECT auth.jwt() ->> 'is_anonymous') IS DISTINCT FROM 'true');

CREATE POLICY "Administrators can read scrape sessions"
  ON public.ad_scrape_sessions FOR SELECT TO authenticated
  USING ((SELECT auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "Administrators can read ads for rescoring"
  ON public.ad_creatives FOR SELECT TO authenticated
  USING ((SELECT auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

REVOKE UPDATE ON public.ad_creatives FROM anon, authenticated;
GRANT UPDATE (win_score) ON public.ad_creatives TO authenticated;

CREATE POLICY "Administrators can rescore ads"
  ON public.ad_creatives FOR UPDATE TO authenticated
  USING ((SELECT auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK ((SELECT auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
