/**
 * Run-specific database queries
 * Fetches run data from Supabase (runs table)
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Run, RunScores } from '@/types';

/**
 * Transforms database run record to app format
 */
function transformRun(dbRun: any): Run {
  const scores: RunScores | undefined = dbRun.saturation_score !== null ? {
    saturation: dbRun.saturation_score,
    longevity: dbRun.longevity_score,
    dissatisfaction: dbRun.dissatisfaction_score,
    misalignment: dbRun.misalignment_score,
    opportunity: dbRun.opportunity_score,
    confidence: dbRun.confidence_score,
  } : undefined;

  return {
    id: dbRun.id,
    projectId: dbRun.project_id,
    nicheQuery: dbRun.niche_query,
    seedTerms: dbRun.seed_terms || [],
    competitors: dbRun.competitors || [],
    geo: dbRun.geo,
    status: dbRun.status,
    startedAt: dbRun.started_at ? new Date(dbRun.started_at) : undefined,
    finishedAt: dbRun.finished_at ? new Date(dbRun.finished_at) : undefined,
    error: dbRun.error,
    scores,
  };
}

/**
 * Fetches all runs for a project
 */
export async function fetchAllRuns(
  supabase: SupabaseClient,
  projectId: string
): Promise<Run[]> {
  const { data, error } = await supabase
    .from('runs')
    .select('*')
    .eq('project_id', projectId)
    .order('started_at', { ascending: false });

  if (error) {
    console.error('Error fetching all runs:', error);
    return [];
  }

  return (data || []).map(transformRun);
}

/**
 * Fetches completed runs the current account can access, optionally within one project.
 */
export async function fetchCompletedRuns(
  supabase: SupabaseClient,
  projectId?: string
): Promise<Run[]> {
  let query = supabase
    .from('runs')
    .select('*')
    .eq('status', 'complete');

  if (projectId) query = query.eq('project_id', projectId);

  const { data, error } = await query.order('started_at', { ascending: false });

  if (error) {
    console.error('Error fetching completed runs:', error);
    return [];
  }

  return (data || []).map(transformRun);
}

/**
 * Fetches runs by specific IDs (for comparison view)
 */
export async function fetchRunsByIds(
  supabase: SupabaseClient,
  runIds: string[]
): Promise<Run[]> {
  if (!runIds || runIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('runs')
    .select('*')
    .in('id', runIds)
    .order('started_at', { ascending: false });

  if (error) {
    console.error('Error fetching runs by IDs:', error);
    return [];
  }

  return (data || []).map(transformRun);
}
