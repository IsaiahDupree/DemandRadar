/**
 * Idea-specific database queries
 * Fetches concept ideas and app store data from Supabase
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { ConceptIdea, AppStoreResult, ConceptMetrics, AppPlatform } from '@/types';

/**
 * Transforms database concept idea to app format
 */
function transformConceptIdea(dbIdea: any): ConceptIdea {
  const metrics: ConceptMetrics | undefined = dbIdea.opportunity_score !== null ? {
    cpcLow: dbIdea.cpc_low,
    cpcExpected: dbIdea.cpc_expected,
    cpcHigh: dbIdea.cpc_high,
    cacLow: dbIdea.cac_low,
    cacExpected: dbIdea.cac_expected,
    cacHigh: dbIdea.cac_high,
    tamLow: dbIdea.tam_low,
    tamExpected: dbIdea.tam_expected,
    tamHigh: dbIdea.tam_high,
    implementationDifficulty: dbIdea.implementation_difficulty,
    humanTouchLevel: dbIdea.human_touch_level,
    autonomousSuitability: dbIdea.autonomous_suitability,
    buildDifficulty: dbIdea.build_difficulty,
    distributionDifficulty: dbIdea.distribution_difficulty,
    opportunityScore: dbIdea.opportunity_score,
    confidence: dbIdea.confidence,
  } : undefined;

  return {
    id: dbIdea.id,
    runId: dbIdea.run_id,
    name: dbIdea.name,
    oneLiner: dbIdea.one_liner,
    platformRecommendation: dbIdea.platform_recommendation,
    platformReasoning: dbIdea.platform_reasoning,
    industry: dbIdea.industry,
    icp: dbIdea.icp,
    businessModel: dbIdea.business_model,
    gapThesis: dbIdea.gap_thesis,
    mvpSpec: dbIdea.mvp_spec || {
      mustHaves: [],
      nonGoals: [],
      differentiator: '',
      pricingModel: '',
      successCriteria: [],
    },
    metrics,
  };
}

/**
 * Transforms database app store result to app format
 */
function transformAppStoreResult(dbApp: any): AppStoreResult {
  return {
    id: dbApp.id,
    runId: dbApp.run_id,
    platform: dbApp.platform,
    appName: dbApp.app_name,
    appId: dbApp.app_id,
    developer: dbApp.developer,
    rating: dbApp.rating,
    reviewCount: dbApp.review_count,
    description: dbApp.description,
    category: dbApp.category,
    price: dbApp.price,
  };
}

/**
 * Fetches concept ideas for a run
 */
export async function fetchConceptIdeas(
  supabase: SupabaseClient,
  runId: string
): Promise<ConceptIdea[]> {
  const { data, error } = await supabase
    .from('concept_ideas')
    .select('*')
    .eq('run_id', runId)
    .order('opportunity_score', { ascending: false });

  if (error) {
    console.error('Error fetching concept ideas:', error);
    return [];
  }

  return (data || []).map(transformConceptIdea);
}

/**
 * Fetches app store results for a run
 * Optionally filtered by platform
 */
export async function fetchAppStoreResults(
  supabase: SupabaseClient,
  runId: string,
  platform?: AppPlatform
): Promise<AppStoreResult[]> {
  let query = supabase
    .from('app_store_results')
    .select('*')
    .eq('run_id', runId);

  if (platform) {
    query = query.eq('platform', platform);
  }

  const { data, error } = await query.order('rating', { ascending: false });

  if (error) {
    console.error('Error fetching app store results:', error);
    return [];
  }

  return (data || []).map(transformAppStoreResult);
}
