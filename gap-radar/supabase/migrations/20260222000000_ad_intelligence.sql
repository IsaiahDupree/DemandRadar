-- ============================================================
-- Ad Intelligence: Expand ad_creatives + winning ad scoring
-- ============================================================

-- 1. Add scraped data columns to ad_creatives
ALTER TABLE ad_creatives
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

-- 2. Winning ad scoring columns
ALTER TABLE ad_creatives
  ADD COLUMN IF NOT EXISTS run_days INTEGER GENERATED ALWAYS AS (
    CASE 
      WHEN first_seen IS NOT NULL AND last_seen IS NOT NULL 
      THEN GREATEST(1, EXTRACT(DAY FROM last_seen - first_seen)::INTEGER)
      WHEN first_seen IS NOT NULL AND is_active = true
      THEN GREATEST(1, EXTRACT(DAY FROM NOW() - first_seen)::INTEGER)
      ELSE NULL
    END
  ) STORED,
  ADD COLUMN IF NOT EXISTS run_phase TEXT GENERATED ALWAYS AS (
    CASE
      WHEN first_seen IS NULL THEN 'unknown'
      WHEN EXTRACT(DAY FROM COALESCE(last_seen, NOW()) - first_seen) < 7 THEN 'testing'
      WHEN EXTRACT(DAY FROM COALESCE(last_seen, NOW()) - first_seen) < 30 THEN 'promising'
      WHEN EXTRACT(DAY FROM COALESCE(last_seen, NOW()) - first_seen) < 90 THEN 'winner'
      ELSE 'evergreen'
    END
  ) STORED,
  ADD COLUMN IF NOT EXISTS win_score NUMERIC DEFAULT 0;

-- 3. Unique constraint on library_id to support upserts
CREATE UNIQUE INDEX IF NOT EXISTS idx_ad_creatives_library_id 
  ON ad_creatives(library_id) WHERE library_id IS NOT NULL;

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
