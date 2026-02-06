/**
 * Brand-specific database queries
 * Fetches brand data from Supabase (ad_creatives, gap_opportunities)
 */

import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Fetches the brand name by searching for advertiser_name in ad_creatives
 * Returns the first matching advertiser_name or null if not found
 */
export async function fetchBrandById(
  supabase: SupabaseClient,
  runIds: string[],
  brandId: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from('ad_creatives')
    .select('advertiser_name')
    .in('run_id', runIds)
    .ilike('advertiser_name', `%${brandId.replace(/-/g, ' ')}%`)
    .limit(1);

  if (error) {
    console.error('Error fetching brand by ID:', error);
    return null;
  }

  return data && data.length > 0 ? data[0].advertiser_name : null;
}

/**
 * Fetches all ad creatives for a specific brand/advertiser
 * Transforms database format to app format with computed fields
 */
export async function fetchBrandAds(
  supabase: SupabaseClient,
  runIds: string[],
  brandId: string
) {
  const { data, error } = await supabase
    .from('ad_creatives')
    .select('*')
    .in('run_id', runIds)
    .ilike('advertiser_name', `%${brandId.replace(/-/g, ' ')}%`)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching brand ads:', error);
    return [];
  }

  // Transform ads to app format
  return (data || []).map((ad: any) => ({
    id: ad.id,
    source: ad.source,
    advertiserName: ad.advertiser_name,
    creativeText: ad.creative_text,
    headline: ad.headline,
    description: ad.description,
    cta: ad.cta,
    landingUrl: ad.landing_url,
    firstSeen: ad.first_seen ? new Date(ad.first_seen) : undefined,
    lastSeen: ad.last_seen ? new Date(ad.last_seen) : undefined,
    isActive: ad.is_active,
    mediaType: ad.media_type,
    daysRunning: ad.first_seen && ad.last_seen
      ? Math.floor((new Date(ad.last_seen).getTime() - new Date(ad.first_seen).getTime()) / (1000 * 60 * 60 * 24))
      : 0,
  }));
}

/**
 * Fetches gap opportunities for a brand's runs
 * Returns top gaps by opportunity score
 */
export async function fetchBrandGaps(
  supabase: SupabaseClient,
  runIds: string[],
  limit: number = 5
) {
  const { data, error } = await supabase
    .from('gap_opportunities')
    .select('*')
    .in('run_id', runIds)
    .order('opportunity_score', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching brand gaps:', error);
    return [];
  }

  // Transform gaps to app format
  return (data || []).map((gap: any) => ({
    id: gap.id,
    runId: gap.run_id,
    gapType: gap.gap_type,
    title: gap.title,
    problem: gap.problem,
    evidenceAds: gap.evidence_ads || [],
    evidenceReddit: gap.evidence_reddit || [],
    recommendation: gap.recommendation,
    opportunityScore: gap.opportunity_score,
    confidence: gap.confidence,
  }));
}

/**
 * Fetches all brand data including ads and gaps
 * This is the main function used by the brand detail page
 */
export async function fetchBrandData(
  supabase: SupabaseClient,
  runIds: string[],
  brandId: string
) {
  // Fetch brand name and data in parallel
  const [brandName, ads, gaps] = await Promise.all([
    fetchBrandById(supabase, runIds, brandId),
    fetchBrandAds(supabase, runIds, brandId),
    fetchBrandGaps(supabase, runIds, 5),
  ]);

  return {
    brandName,
    ads,
    gaps,
  };
}
