-- ============================================================
-- Ad Intelligence: Expand ad_creatives + winning ad scoring
-- ============================================================

-- 1. Add fields for independent library scans, which do not belong to a report run.
ALTER TABLE ad_creatives
  ALTER COLUMN run_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS library_id TEXT,
  ADD COLUMN IF NOT EXISTS landing_domain TEXT,
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS video_url TEXT,
  ADD COLUMN IF NOT EXISTS video_poster_url TEXT,
  ADD COLUMN IF NOT EXISTS video_duration_seconds NUMERIC,
  ADD COLUMN IF NOT EXISTS video_width INTEGER,
  ADD COLUMN IF NOT EXISTS video_height INTEGER,
  ADD COLUMN IF NOT EXISTS advertiser_page_id TEXT,
  ADD COLUMN IF NOT EXISTS advertiser_profile_url TEXT,
  ADD COLUMN IF NOT EXISTS advertiser_page_slug TEXT,
  ADD COLUMN IF NOT EXISTS has_multiple_versions BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS shared_creative_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS platform_count INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS price_text TEXT,
  ADD COLUMN IF NOT EXISTS video_duration_text TEXT,
  ADD COLUMN IF NOT EXISTS platforms TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS scraped_by TEXT CHECK (scraped_by IN ('safari', 'playwright', 'api', 'manual')),
  ADD COLUMN IF NOT EXISTS scrape_session_id TEXT;

-- 2. Record duration at ingestion or rescoring. Stored generated columns
-- cannot use the current time, and these values should stay indexed.
ALTER TABLE ad_creatives
  ADD COLUMN IF NOT EXISTS run_days INTEGER,
  ADD COLUMN IF NOT EXISTS run_phase TEXT DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS win_score NUMERIC DEFAULT 0;

CREATE OR REPLACE FUNCTION public.update_ad_creative_run_duration()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  last_observed_at timestamptz;
BEGIN
  last_observed_at := COALESCE(NEW.last_seen, CASE WHEN NEW.is_active THEN statement_timestamp() END);
  NEW.run_days := CASE
    WHEN NEW.first_seen IS NULL OR last_observed_at IS NULL THEN NULL
    ELSE GREATEST(1, ROUND(EXTRACT(EPOCH FROM last_observed_at - NEW.first_seen) / 86400)::integer)
  END;
  NEW.run_phase := CASE
    WHEN NEW.run_days IS NULL THEN 'unknown'
    WHEN NEW.run_days < 7 THEN 'testing'
    WHEN NEW.run_days < 30 THEN 'promising'
    WHEN NEW.run_days < 90 THEN 'winner'
    ELSE 'evergreen'
  END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER ad_creatives_update_run_duration
BEFORE INSERT OR UPDATE OF first_seen, last_seen, is_active, win_score ON public.ad_creatives
FOR EACH ROW EXECUTE FUNCTION public.update_ad_creative_run_duration();

UPDATE public.ad_creatives SET win_score = win_score WHERE first_seen IS NOT NULL;

-- 3. A regular unique index supports ON CONFLICT (library_id) and allows multiple NULL IDs.
CREATE UNIQUE INDEX IF NOT EXISTS idx_ad_creatives_library_id ON ad_creatives(library_id);

-- 4. Indexes for ad intelligence queries
CREATE INDEX IF NOT EXISTS idx_ad_creatives_advertiser ON ad_creatives(advertiser_name);
CREATE INDEX IF NOT EXISTS idx_ad_creatives_landing_domain ON ad_creatives(landing_domain);
CREATE INDEX IF NOT EXISTS idx_ad_creatives_run_days ON ad_creatives(run_days DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_ad_creatives_win_score ON ad_creatives(win_score DESC);
CREATE INDEX IF NOT EXISTS idx_ad_creatives_first_seen ON ad_creatives(first_seen DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_ad_creatives_is_active ON ad_creatives(is_active);
CREATE INDEX IF NOT EXISTS idx_ad_creatives_scrape_session ON ad_creatives(scrape_session_id);

-- 5. Ad scrape sessions — tracks each scrape run for deduplication
CREATE TABLE IF NOT EXISTS ad_scrape_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  query TEXT NOT NULL,
  country TEXT DEFAULT 'US',
  filters JSONB DEFAULT '{}',
  total_results INTEGER DEFAULT 0,
  ads_extracted INTEGER DEFAULT 0,
  ads_new INTEGER DEFAULT 0,
  ads_updated INTEGER DEFAULT 0,
  scraped_by TEXT CHECK (scraped_by IN ('safari', 'playwright', 'api', 'manual')),
  source_url TEXT,
  duration_ms INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 6. Niche trend tracking — aggregates per niche over time
CREATE TABLE IF NOT EXISTS niche_trends (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  niche_query TEXT NOT NULL,
  snapshot_date DATE NOT NULL DEFAULT CURRENT_DATE,
  active_advertisers INTEGER DEFAULT 0,
  new_advertisers_7d INTEGER DEFAULT 0,
  total_active_ads INTEGER DEFAULT 0,
  avg_run_days NUMERIC DEFAULT 0,
  median_run_days NUMERIC DEFAULT 0,
  ads_with_video_pct NUMERIC DEFAULT 0,
  ads_with_multiple_versions INTEGER DEFAULT 0,
  top_ctas TEXT[] DEFAULT '{}',
  top_landing_domains TEXT[] DEFAULT '{}',
  trend_score NUMERIC DEFAULT 0,
  trend_phase TEXT CHECK (trend_phase IN ('emerging', 'growing', 'mature', 'declining')),
  raw_stats JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(niche_query, snapshot_date)
);

CREATE INDEX IF NOT EXISTS idx_niche_trends_query ON niche_trends(niche_query);
CREATE INDEX IF NOT EXISTS idx_niche_trends_date ON niche_trends(snapshot_date DESC);
CREATE INDEX IF NOT EXISTS idx_niche_trends_score ON niche_trends(trend_score DESC);

-- 7. Advertiser profiles — deduplicated advertiser data
CREATE TABLE IF NOT EXISTS advertiser_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  page_slug TEXT,
  page_id TEXT,
  profile_url TEXT,
  is_numeric_id BOOLEAN DEFAULT false,
  first_seen_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_seen_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  total_ads_seen INTEGER DEFAULT 0,
  active_ads_count INTEGER DEFAULT 0,
  niches TEXT[] DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(name)
);

CREATE INDEX IF NOT EXISTS idx_advertiser_profiles_slug ON advertiser_profiles(page_slug);
CREATE INDEX IF NOT EXISTS idx_advertiser_profiles_active ON advertiser_profiles(active_ads_count DESC);
