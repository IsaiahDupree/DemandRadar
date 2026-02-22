/**
 * Winning Ad Scorer
 *
 * Scores ads based on signals that indicate profitability:
 *   1. Run-time analysis (longer run = proven winner)
 *   2. Multi-version indicator (testing/scaling)
 *   3. Platform breadth (cross-platform = bigger budget)
 *   4. Active status (still running = still profitable)
 *   5. Creative sharing (multiple ads reuse = high confidence)
 *
 * Score range: 0–100
 *
 * Based on the strategy from SAAS_AD_INTELLIGENCE_SPEC.md:
 *   1-7 days  = Testing phase
 *   7-30 days = Showing promise
 *   30-90 days = Proven winner
 *   90+ days  = Evergreen performer
 */

export interface AdScoreInput {
  firstSeen?: string | Date | null;
  lastSeen?: string | Date | null;
  isActive?: boolean;
  hasMultipleVersions?: boolean;
  sharedCreativeCount?: number;
  platformCount?: number;
  mediaType?: 'image' | 'video' | 'carousel' | 'unknown';
  hasCta?: boolean;
  hasLandingUrl?: boolean;
  hasHeadline?: boolean;
}

export interface AdScore {
  total: number;           // 0-100 composite score
  runDays: number;         // Calculated run duration
  runPhase: RunPhase;      // testing | promising | winner | evergreen
  breakdown: ScoreBreakdown;
}

export type RunPhase = 'unknown' | 'testing' | 'promising' | 'winner' | 'evergreen';

export interface ScoreBreakdown {
  runTimeScore: number;        // 0-40 (heaviest weight)
  activeBonus: number;         // 0-15
  multiVersionBonus: number;   // 0-15
  platformBreadth: number;     // 0-10
  creativeSharingBonus: number;// 0-10
  completenessScore: number;   // 0-10
}

/**
 * Score a single ad based on available signals.
 */
export function scoreAd(input: AdScoreInput): AdScore {
  const runDays = calculateRunDays(input);
  const runPhase = classifyRunPhase(runDays);

  const breakdown: ScoreBreakdown = {
    runTimeScore: scoreRunTime(runDays),
    activeBonus: input.isActive ? 15 : 0,
    multiVersionBonus: input.hasMultipleVersions ? 15 : 0,
    platformBreadth: scorePlatformBreadth(input.platformCount || 1),
    creativeSharingBonus: scoreCreativeSharing(input.sharedCreativeCount || 0),
    completenessScore: scoreCompleteness(input),
  };

  const total = Math.min(100, Math.round(
    breakdown.runTimeScore +
    breakdown.activeBonus +
    breakdown.multiVersionBonus +
    breakdown.platformBreadth +
    breakdown.creativeSharingBonus +
    breakdown.completenessScore
  ));

  return { total, runDays, runPhase, breakdown };
}

/**
 * Score multiple ads and return sorted by score descending.
 */
export function scoreAndRank<T extends AdScoreInput>(
  ads: T[]
): (T & { _score: AdScore })[] {
  return ads
    .map(ad => ({ ...ad, _score: scoreAd(ad) }))
    .sort((a, b) => b._score.total - a._score.total);
}

/**
 * Filter ads to only proven winners (score >= threshold).
 */
export function filterWinners<T extends AdScoreInput>(
  ads: T[],
  minScore: number = 50
): (T & { _score: AdScore })[] {
  return scoreAndRank(ads).filter(ad => ad._score.total >= minScore);
}

// ── Internal scoring functions ───────────────────────────────────

function calculateRunDays(input: AdScoreInput): number {
  if (!input.firstSeen) return 0;

  const start = new Date(input.firstSeen);
  if (isNaN(start.getTime())) return 0;

  let end: Date;
  if (input.lastSeen) {
    end = new Date(input.lastSeen);
    if (isNaN(end.getTime())) end = new Date();
  } else if (input.isActive) {
    end = new Date();
  } else {
    return 0;
  }

  return Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
}

function classifyRunPhase(runDays: number): RunPhase {
  if (runDays === 0) return 'unknown';
  if (runDays < 7) return 'testing';
  if (runDays < 30) return 'promising';
  if (runDays < 90) return 'winner';
  return 'evergreen';
}

/**
 * Run-time score: 0-40 points.
 * Logarithmic curve — fast gains early, diminishing returns after 90 days.
 */
function scoreRunTime(runDays: number): number {
  if (runDays === 0) return 0;
  if (runDays < 7) return Math.round((runDays / 7) * 10);        // 0-10
  if (runDays < 30) return Math.round(10 + ((runDays - 7) / 23) * 10); // 10-20
  if (runDays < 90) return Math.round(20 + ((runDays - 30) / 60) * 10); // 20-30
  // 90+ days: 30-40, asymptotic
  return Math.round(30 + Math.min(10, ((runDays - 90) / 180) * 10));
}

/**
 * Platform breadth: 0-10 points.
 * More platforms = bigger ad spend = more confidence.
 */
function scorePlatformBreadth(platformCount: number): number {
  if (platformCount <= 1) return 0;
  if (platformCount === 2) return 4;
  if (platformCount === 3) return 7;
  return 10; // 4+ platforms
}

/**
 * Creative sharing: 0-10 points.
 * Multiple ads reusing the same creative = high confidence in that creative.
 */
function scoreCreativeSharing(sharedCount: number): number {
  if (sharedCount <= 1) return 0;
  if (sharedCount <= 3) return 3;
  if (sharedCount <= 10) return 6;
  return 10;
}

/**
 * Completeness: 0-10 points.
 * Ads with more data points tend to be more sophisticated.
 */
function scoreCompleteness(input: AdScoreInput): number {
  let score = 0;
  if (input.hasCta) score += 2;
  if (input.hasLandingUrl) score += 2;
  if (input.hasHeadline) score += 2;
  if (input.mediaType === 'video') score += 3;
  else if (input.mediaType === 'image') score += 1;
  // Cap at 10
  return Math.min(10, score);
}

// ── Batch scoring for database records ───────────────────────────

export interface DbAdRecord {
  id: string;
  first_seen?: string | null;
  last_seen?: string | null;
  is_active?: boolean;
  media_type?: string | null;
  cta?: string | null;
  landing_url?: string | null;
  headline?: string | null;
  has_multiple_versions?: boolean;
  shared_creative_count?: number;
  platform_count?: number;
}

/**
 * Convert a DB record to a scoring input.
 */
export function dbRecordToScoreInput(record: DbAdRecord): AdScoreInput {
  return {
    firstSeen: record.first_seen,
    lastSeen: record.last_seen,
    isActive: record.is_active ?? false,
    hasMultipleVersions: record.has_multiple_versions ?? false,
    sharedCreativeCount: record.shared_creative_count ?? 0,
    platformCount: record.platform_count ?? 1,
    mediaType: (record.media_type as AdScoreInput['mediaType']) || 'unknown',
    hasCta: !!record.cta,
    hasLandingUrl: !!record.landing_url,
    hasHeadline: !!record.headline,
  };
}

/**
 * Score a batch of DB records and return { id, win_score, run_phase } for bulk update.
 */
export function scoreBatch(records: DbAdRecord[]): {
  id: string;
  win_score: number;
  run_days: number;
  run_phase: RunPhase;
}[] {
  return records.map(record => {
    const score = scoreAd(dbRecordToScoreInput(record));
    return {
      id: record.id,
      win_score: score.total,
      run_days: score.runDays,
      run_phase: score.runPhase,
    };
  });
}
