/**
 * Dashboard data fetching utilities
 * Fetches real data from Supabase for the dashboard
 */

import { Run, GapOpportunity, ConceptIdea } from '@/types';

/**
 * Fetches recent runs for the current user
 */
export async function fetchRecentRuns(supabase: any, userId: string, limit: number = 10): Promise<Run[]> {
  const { data, error } = await supabase
    .from('runs')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching runs:', error);
    return [];
  }

  // Transform database format to app format
  return (data || []).map((run: any) => ({
    id: run.id,
    projectId: run.project_id,
    nicheQuery: run.niche_query,
    seedTerms: run.seed_terms || [],
    competitors: run.competitors || [],
    geo: run.geo,
    status: run.status,
    startedAt: run.started_at ? new Date(run.started_at) : undefined,
    finishedAt: run.finished_at ? new Date(run.finished_at) : undefined,
    error: run.error,
    scores: run.scores,
  }));
}

/**
 * Fetches gap opportunities from recent runs
 */
export async function fetchGapOpportunities(supabase: any, userId: string, limit: number = 10): Promise<GapOpportunity[]> {
  // First get run IDs for this user
  const { data: runs } = await supabase
    .from('runs')
    .select('id')
    .eq('user_id', userId);

  if (!runs || runs.length === 0) {
    return [];
  }

  const runIds = runs.map((r: any) => r.id);

  const { data, error } = await supabase
    .from('gap_opportunities')
    .select('*')
    .in('run_id', runIds)
    .order('opportunity_score', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching gap opportunities:', error);
    return [];
  }

  // Transform database format to app format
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
 * Fetches concept ideas from recent runs
 */
export async function fetchConceptIdeas(supabase: any, userId: string, limit: number = 10): Promise<ConceptIdea[]> {
  // First get run IDs for this user
  const { data: runs } = await supabase
    .from('runs')
    .select('id')
    .eq('user_id', userId);

  if (!runs || runs.length === 0) {
    return [];
  }

  const runIds = runs.map((r: any) => r.id);

  const { data, error } = await supabase
    .from('concept_ideas')
    .select('*')
    .in('run_id', runIds)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching concept ideas:', error);
    return [];
  }

  // Transform database format to app format
  return (data || []).map((idea: any) => ({
    id: idea.id,
    runId: idea.run_id,
    name: idea.name,
    oneLiner: idea.one_liner,
    platformRecommendation: idea.platform_recommendation,
    platformReasoning: idea.platform_reasoning,
    industry: idea.industry,
    icp: idea.icp,
    businessModel: idea.business_model,
    gapThesis: idea.gap_thesis,
    mvpSpec: idea.mvp_spec,
    metrics: idea.metrics,
  }));
}

/**
 * Fetches all dashboard data in parallel
 */
export async function fetchDashboardData(supabase: any, userId: string) {
  const [runs, gapOpportunities, conceptIdeas] = await Promise.all([
    fetchRecentRuns(supabase, userId, 10),
    fetchGapOpportunities(supabase, userId, 10),
    fetchConceptIdeas(supabase, userId, 10),
  ]);

  return {
    runs,
    gapOpportunities,
    conceptIdeas,
  };
}

/**
 * Fetches gaps page data including gaps, clusters, ads, and Reddit mentions
 */
export async function fetchGapsPageData(supabase: any, userId: string) {
  // First get run IDs for this user
  const { data: runs } = await supabase
    .from('runs')
    .select('id')
    .eq('user_id', userId);

  if (!runs || runs.length === 0) {
    return {
      gaps: [],
      clusters: [],
      ads: [],
      redditMentions: [],
    };
  }

  const runIds = runs.map((r: any) => r.id);

  // Fetch all data in parallel
  const [gapsResult, clustersResult, adsResult, redditResult] = await Promise.all([
    // Fetch gap opportunities
    supabase
      .from('gap_opportunities')
      .select('*')
      .in('run_id', runIds)
      .order('opportunity_score', { ascending: false }),

    // Fetch clusters
    supabase
      .from('clusters')
      .select('*')
      .in('run_id', runIds)
      .order('frequency', { ascending: false }),

    // Fetch ad creatives
    supabase
      .from('ad_creatives')
      .select('*')
      .in('run_id', runIds)
      .order('created_at', { ascending: false })
      .limit(50),

    // Fetch Reddit mentions
    supabase
      .from('reddit_mentions')
      .select('*')
      .in('run_id', runIds)
      .order('score', { ascending: false })
      .limit(50),
  ]);

  // Transform gaps
  const gaps = (gapsResult.data || []).map((gap: any) => ({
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

  // Transform clusters
  const clusters = (clustersResult.data || []).map((cluster: any) => ({
    id: cluster.id,
    runId: cluster.run_id,
    clusterType: cluster.cluster_type,
    label: cluster.label,
    examples: cluster.examples || [],
    frequency: cluster.frequency,
    intensity: cluster.intensity,
  }));

  // Transform ads
  const ads = (adsResult.data || []).map((ad: any) => ({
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

  // Transform Reddit mentions
  const redditMentions = (redditResult.data || []).map((mention: any) => ({
    id: mention.id,
    runId: mention.run_id,
    subreddit: mention.subreddit,
    type: mention.type,
    title: mention.title,
    body: mention.body,
    score: mention.score,
    numComments: mention.num_comments,
    permalink: mention.permalink,
    matchedEntities: mention.matched_entities || [],
    postedAt: mention.posted_at ? new Date(mention.posted_at) : undefined,
  }));

  return {
    gaps,
    clusters,
    ads,
    redditMentions,
  };
}

/**
 * Fetches UGC page data including UGC assets and recommendations
 */
export async function fetchUGCPageData(supabase: any, userId: string) {
  // First get run IDs for this user
  const { data: runs } = await supabase
    .from('runs')
    .select('id')
    .eq('user_id', userId);

  if (!runs || runs.length === 0) {
    return {
      ugcAssets: [],
      recommendations: [],
    };
  }

  const runIds = runs.map((r: any) => r.id);

  // Fetch UGC assets
  const { data: ugcData, error: ugcError } = await supabase
    .from('ugc_assets')
    .select(`
      *,
      ugc_metrics (
        views,
        likes,
        comments,
        shares,
        reach_unique_users,
        engagement_rate
      )
    `)
    .in('run_id', runIds)
    .order('created_at', { ascending: false });

  if (ugcError) {
    console.error('Error fetching UGC assets:', ugcError);
  }

  // Transform UGC assets
  const ugcAssets = (ugcData || []).map((asset: any) => ({
    id: asset.id,
    runId: asset.run_id,
    source: asset.source,
    platform: asset.platform,
    url: asset.url,
    thumbnailUrl: asset.thumbnail_url,
    caption: asset.caption,
    postedAt: asset.posted_at ? new Date(asset.posted_at) : undefined,
    metrics: asset.ugc_metrics?.[0] || {},
  }));

  // For recommendations, we would typically fetch from a separate table
  // For now, return empty array since there's no ugc_recommendations table in schema
  const recommendations: any[] = [];

  return {
    ugcAssets,
    recommendations,
  };
}

/**
 * Fetches brand/advertiser data including ads and related gaps
 */
export async function fetchBrandData(supabase: any, userId: string, brandId: string) {
  // First get run IDs for this user
  const { data: runs } = await supabase
    .from('runs')
    .select('id')
    .eq('user_id', userId);

  if (!runs || runs.length === 0) {
    return {
      brandName: null,
      ads: [],
      gaps: [],
    };
  }

  const runIds = runs.map((r: any) => r.id);

  // Fetch ads for this brand across all user's runs
  const { data: ads, error: adsError } = await supabase
    .from('ad_creatives')
    .select('*')
    .in('run_id', runIds)
    .ilike('advertiser_name', `%${brandId.replace(/-/g, ' ')}%`)
    .order('created_at', { ascending: false });

  if (adsError) {
    console.error('Error fetching brand ads:', adsError);
  }

  // Get the brand name from the first ad
  const brandName = ads && ads.length > 0 ? ads[0].advertiser_name : null;

  // Transform ads to app format
  const transformedAds = (ads || []).map((ad: any) => ({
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

  // Fetch related gaps (simplified - in production would be based on actual data relationships)
  const { data: gaps, error: gapsError } = await supabase
    .from('gap_opportunities')
    .select('*')
    .in('run_id', runIds)
    .order('opportunity_score', { ascending: false })
    .limit(5);

  if (gapsError) {
    console.error('Error fetching brand gaps:', gapsError);
  }

  // Transform gaps to app format
  const transformedGaps = (gaps || []).map((gap: any) => ({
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

  return {
    brandName,
    ads: transformedAds,
    gaps: transformedGaps,
  };
}
