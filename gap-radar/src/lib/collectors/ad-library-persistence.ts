/**
 * Ad Library Persistence Layer
 *
 * Saves scraped ads to Supabase with:
 *   - Upsert by library_id (deduplication)
 *   - Win score calculation
 *   - Scrape session tracking
 *   - Advertiser profile aggregation
 *   - Niche trend snapshot generation
 */

import { createServiceClient } from '@/lib/supabase/service';
import { scoreAd, type AdScoreInput } from '@/lib/scoring/winning-ad-scorer';
import { buildSnapshotFromAds, calculateTrendScore, type AdDataForTrend } from '@/lib/scoring/trend-detector';
import type { ScrapedAd, AdLibraryScraperResult } from './ad-library-scraper';

export interface PersistResult {
  sessionId: string;
  totalAds: number;
  newAds: number;
  updatedAds: number;
  trendScore?: number;
  trendPhase?: string;
  errors: string[];
}

/**
 * Persist a full scrape result to Supabase.
 * Creates a session, upserts ads, scores them, updates advertiser profiles,
 * and generates a niche trend snapshot.
 */
export async function persistScrapeResult(
  result: AdLibraryScraperResult,
  scrapedBy: 'safari' | 'playwright' | 'api' | 'manual' = 'playwright',
  sourceUrl?: string,
  durationMs?: number
): Promise<PersistResult> {
  const supabase = createServiceClient();
  const errors: string[] = [];
  let newAds = 0;
  let updatedAds = 0;

  // 1. Create scrape session
  const { data: session, error: sessionError } = await supabase
    .from('ad_scrape_sessions')
    .insert({
      query: result.query,
      country: result.country,
      total_results: result.totalResults,
      ads_extracted: result.ads.length,
      scraped_by: scrapedBy,
      source_url: sourceUrl,
      duration_ms: durationMs,
    })
    .select('id')
    .single();

  if (sessionError || !session) {
    errors.push(`Session create failed: ${sessionError?.message}`);
    return { sessionId: '', totalAds: result.ads.length, newAds: 0, updatedAds: 0, errors };
  }

  const sessionId = session.id;

  // 2. Upsert each ad
  for (const ad of result.ads) {
    if (!ad.libraryId) continue;

    const scoreInput: AdScoreInput = {
      firstSeen: ad.startDate || undefined,
      isActive: ad.isActive ?? true,
      hasMultipleVersions: ad.hasMultipleVersions,
      sharedCreativeCount: ad.sharedCreativeCount,
      platformCount: ad.platformIconCount || ad.platforms?.length || 1,
      mediaType: ad.mediaType,
      hasCta: !!ad.cta,
      hasLandingUrl: !!ad.landingUrl,
      hasHeadline: !!ad.headline,
    };
    const score = scoreAd(scoreInput);

    const record = {
      source: 'meta' as const,
      library_id: ad.libraryId,
      advertiser_name: ad.advertiserName,
      creative_text: ad.creativeText,
      headline: ad.headline,
      description: ad.description,
      cta: ad.cta,
      landing_url: ad.landingUrl,
      landing_domain: ad.landingDomain,
      first_seen: parseDate(ad.startDate),
      is_active: ad.isActive ?? true,
      media_type: ad.mediaType || 'unknown',
      image_url: ad.imageUrl,
      video_url: ad.videoUrl,
      video_poster_url: ad.videoPosterUrl,
      video_duration_seconds: ad.videoDuration,
      video_width: ad.videoWidth,
      video_height: ad.videoHeight,
      advertiser_page_id: ad.advertiserPageId,
      advertiser_profile_url: ad.advertiserProfileUrl,
      advertiser_page_slug: ad.advertiserPageSlug,
      has_multiple_versions: ad.hasMultipleVersions || false,
      shared_creative_count: ad.sharedCreativeCount || 0,
      platform_count: ad.platformIconCount || ad.platforms?.length || 1,
      price_text: ad.priceText,
      video_duration_text: ad.videoDurationText,
      platforms: ad.platforms || [],
      scraped_by: scrapedBy,
      scrape_session_id: sessionId,
      win_score: score.total,
      raw_payload: {
        library_id: ad.libraryId,
        platforms: ad.platforms,
        impressions: ad.impressions,
        scraped_by: scrapedBy,
        session_id: sessionId,
      },
    };

    // Upsert by library_id
    const { error: upsertError, data: upsertData } = await supabase
      .from('ad_creatives')
      .upsert(record, {
        onConflict: 'library_id',
        ignoreDuplicates: false,
      })
      .select('id, created_at, updated_at')
      .single();

    if (upsertError) {
      // Fallback: try insert without upsert (if unique index doesn't exist yet)
      const { error: insertError } = await supabase
        .from('ad_creatives')
        .insert({ ...record, run_id: null as any });
      if (insertError) {
        errors.push(`Ad ${ad.libraryId}: ${insertError.message}`);
      } else {
        newAds++;
      }
    } else {
      // Check if this was a new insert or an update
      if (upsertData) newAds++;
      else updatedAds++;
    }
  }

  // 3. Update session with counts
  await supabase
    .from('ad_scrape_sessions')
    .update({ ads_new: newAds, ads_updated: updatedAds })
    .eq('id', sessionId);

  // 4. Upsert advertiser profiles
  await upsertAdvertiserProfiles(supabase, result);

  // 5. Generate niche trend snapshot
  let trendScore: number | undefined;
  let trendPhase: string | undefined;
  try {
    const trendResult = await generateTrendSnapshot(supabase, result);
    trendScore = trendResult?.trendScore;
    trendPhase = trendResult?.trendPhase;
  } catch (e: any) {
    errors.push(`Trend snapshot: ${e.message}`);
  }

  return { sessionId, totalAds: result.ads.length, newAds, updatedAds, trendScore, trendPhase, errors };
}

// ── Advertiser profile aggregation ───────────────────────────────

async function upsertAdvertiserProfiles(
  supabase: ReturnType<typeof createServiceClient>,
  result: AdLibraryScraperResult
): Promise<void> {
  const seen = new Map<string, ScrapedAd>();
  for (const ad of result.ads) {
    if (ad.advertiserName && !seen.has(ad.advertiserName)) {
      seen.set(ad.advertiserName, ad);
    }
  }

  for (const [name, ad] of seen) {
    const adsForAdvertiser = result.ads.filter(a => a.advertiserName === name);
    const activeCount = adsForAdvertiser.filter(a => a.isActive !== false).length;

    await supabase
      .from('advertiser_profiles')
      .upsert({
        name,
        page_slug: ad.advertiserPageSlug || undefined,
        page_id: ad.advertiserPageId || undefined,
        profile_url: ad.advertiserProfileUrl || undefined,
        last_seen_at: new Date().toISOString(),
        total_ads_seen: adsForAdvertiser.length,
        active_ads_count: activeCount,
      }, {
        onConflict: 'name',
        ignoreDuplicates: false,
      });
  }
}

// ── Trend snapshot generation ────────────────────────────────────

async function generateTrendSnapshot(
  supabase: ReturnType<typeof createServiceClient>,
  result: AdLibraryScraperResult
): Promise<{ trendScore: number; trendPhase: string } | null> {
  if (result.ads.length === 0) return null;

  // Get previous advertiser list for this niche
  const { data: previousSnapshot } = await supabase
    .from('niche_trends')
    .select('raw_stats')
    .eq('niche_query', result.query)
    .order('snapshot_date', { ascending: false })
    .limit(1)
    .single();

  const previousAdvertisers: string[] = previousSnapshot?.raw_stats?.advertisers || [];

  // Build ad data for trend calculation
  const adDataForTrend: AdDataForTrend[] = result.ads.map(ad => {
    const runDays = ad.startDate ? calculateRunDaysFromDate(ad.startDate) : 0;
    return {
      advertiserName: ad.advertiserName,
      isActive: ad.isActive,
      runDays,
      mediaType: ad.mediaType,
      hasMultipleVersions: ad.hasMultipleVersions,
      cta: ad.cta,
      landingDomain: ad.landingDomain,
    };
  });

  const snapshot = buildSnapshotFromAds(result.query, adDataForTrend, previousAdvertisers);
  const trendResult = calculateTrendScore(snapshot);

  // Get all current advertisers for the raw_stats
  const advertisers = [...new Set(result.ads.map(a => a.advertiserName).filter(Boolean))];

  // Upsert the trend snapshot (one per day per niche)
  await supabase
    .from('niche_trends')
    .upsert({
      niche_query: result.query,
      snapshot_date: snapshot.snapshotDate,
      active_advertisers: snapshot.activeAdvertisers,
      new_advertisers_7d: snapshot.newAdvertisers7d,
      total_active_ads: snapshot.totalActiveAds,
      avg_run_days: snapshot.avgRunDays,
      median_run_days: snapshot.medianRunDays,
      ads_with_video_pct: snapshot.adsWithVideoPct,
      ads_with_multiple_versions: snapshot.adsWithMultipleVersions,
      top_ctas: snapshot.topCtas,
      top_landing_domains: snapshot.topLandingDomains,
      trend_score: trendResult.trendScore,
      trend_phase: trendResult.trendPhase,
      raw_stats: {
        advertisers,
        signals: trendResult.signals,
        recommendation: trendResult.recommendation,
      },
    }, {
      onConflict: 'niche_query,snapshot_date',
      ignoreDuplicates: false,
    });

  return { trendScore: trendResult.trendScore, trendPhase: trendResult.trendPhase };
}

// ── Helpers ──────────────────────────────────────────────────────

function parseDate(dateStr: string | undefined): string | undefined {
  if (!dateStr) return undefined;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return undefined;
    return d.toISOString();
  } catch {
    return undefined;
  }
}

function calculateRunDaysFromDate(dateStr: string): number {
  try {
    const start = new Date(dateStr);
    if (isNaN(start.getTime())) return 0;
    const now = new Date();
    return Math.max(1, Math.round((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
  } catch {
    return 0;
  }
}
