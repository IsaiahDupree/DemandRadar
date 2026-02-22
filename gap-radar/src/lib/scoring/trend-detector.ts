/**
 * Niche Trend Detector
 *
 * Calculates a trend score for a niche based on ad activity signals:
 *   trend_score = (new_advertisers * 0.4) +
 *                 (spend_growth * 0.3) +
 *                 (creative_diversity * 0.3)
 *
 * From SAAS_AD_INTELLIGENCE_SPEC.md:
 *   - Emerging:  New advertisers, short run times → build fast
 *   - Growing:   Increasing spend, longer run times → enter with differentiation
 *   - Mature:    Stable advertisers, evergreen ads → compete on features/price
 *   - Declining: Decreasing spend, fewer new ads → avoid or pivot
 */

export type TrendPhase = 'emerging' | 'growing' | 'mature' | 'declining';

export interface NicheSnapshot {
  nicheQuery: string;
  snapshotDate: string;            // ISO date
  activeAdvertisers: number;
  newAdvertisers7d: number;        // New advertisers in last 7 days
  totalActiveAds: number;
  avgRunDays: number;
  medianRunDays: number;
  adsWithVideoPct: number;         // 0-100
  adsWithMultipleVersions: number;
  topCtas: string[];
  topLandingDomains: string[];
}

export interface TrendResult {
  nicheQuery: string;
  trendScore: number;              // 0-100
  trendPhase: TrendPhase;
  signals: TrendSignals;
  recommendation: string;
}

export interface TrendSignals {
  newAdvertiserScore: number;      // 0-40
  spendGrowthScore: number;        // 0-30
  creativeDiversityScore: number;  // 0-30
  avgRunDays: number;
  advertiserCount: number;
  newAdvertiserPct: number;
  videoAdPct: number;
  multiVersionPct: number;
}

/**
 * Calculate trend score from a single snapshot.
 * For full trend detection, compare snapshots over time with `detectTrendChange`.
 */
export function calculateTrendScore(snapshot: NicheSnapshot): TrendResult {
  const signals = computeSignals(snapshot);

  const trendScore = Math.min(100, Math.round(
    signals.newAdvertiserScore +
    signals.spendGrowthScore +
    signals.creativeDiversityScore
  ));

  const trendPhase = classifyTrend(snapshot, trendScore);

  const recommendation = generateRecommendation(trendPhase, snapshot, trendScore);

  return {
    nicheQuery: snapshot.nicheQuery,
    trendScore,
    trendPhase,
    signals,
    recommendation,
  };
}

/**
 * Compare two snapshots (current vs previous) to detect trend changes.
 */
export function detectTrendChange(
  current: NicheSnapshot,
  previous: NicheSnapshot
): TrendResult & { delta: TrendDelta } {
  const result = calculateTrendScore(current);

  // Adjust spend growth based on comparison
  const advertiserGrowth = previous.activeAdvertisers > 0
    ? (current.activeAdvertisers - previous.activeAdvertisers) / previous.activeAdvertisers
    : 0;
  const adGrowth = previous.totalActiveAds > 0
    ? (current.totalActiveAds - previous.totalActiveAds) / previous.totalActiveAds
    : 0;

  // Re-score spend growth with actual comparison data
  const adjustedSpendGrowth = Math.min(30, Math.max(0, Math.round(
    (advertiserGrowth * 15 + adGrowth * 15) * 100
  )));

  const adjustedTotal = Math.min(100, Math.round(
    result.signals.newAdvertiserScore +
    adjustedSpendGrowth +
    result.signals.creativeDiversityScore
  ));

  const delta: TrendDelta = {
    advertiserChange: current.activeAdvertisers - previous.activeAdvertisers,
    advertiserGrowthPct: Math.round(advertiserGrowth * 100),
    adCountChange: current.totalActiveAds - previous.totalActiveAds,
    adGrowthPct: Math.round(adGrowth * 100),
    avgRunDaysChange: Math.round(current.avgRunDays - previous.avgRunDays),
    scoreChange: adjustedTotal - calculateTrendScore(previous).trendScore,
  };

  return {
    ...result,
    trendScore: adjustedTotal,
    trendPhase: classifyTrend(current, adjustedTotal),
    signals: { ...result.signals, spendGrowthScore: adjustedSpendGrowth },
    delta,
  };
}

export interface TrendDelta {
  advertiserChange: number;
  advertiserGrowthPct: number;
  adCountChange: number;
  adGrowthPct: number;
  avgRunDaysChange: number;
  scoreChange: number;
}

/**
 * Build a NicheSnapshot from raw scraped ad data.
 */
export function buildSnapshotFromAds(
  nicheQuery: string,
  ads: AdDataForTrend[],
  previousAdvertisers: string[] = []
): NicheSnapshot {
  const activeAds = ads.filter(a => a.isActive !== false);
  const advertisers = [...new Set(activeAds.map(a => a.advertiserName).filter(Boolean))];
  const newAdvertisers = advertisers.filter(a => !previousAdvertisers.includes(a));

  const runDaysList = activeAds
    .map(a => a.runDays || 0)
    .filter(d => d > 0)
    .sort((a, b) => a - b);

  const avgRunDays = runDaysList.length > 0
    ? runDaysList.reduce((s, d) => s + d, 0) / runDaysList.length
    : 0;
  const medianRunDays = runDaysList.length > 0
    ? runDaysList[Math.floor(runDaysList.length / 2)]
    : 0;

  const videoAds = activeAds.filter(a => a.mediaType === 'video').length;
  const multiVersionAds = activeAds.filter(a => a.hasMultipleVersions).length;

  // Top CTAs
  const ctaCounts: Record<string, number> = {};
  activeAds.forEach(a => { if (a.cta) ctaCounts[a.cta] = (ctaCounts[a.cta] || 0) + 1; });
  const topCtas = Object.entries(ctaCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([cta]) => cta);

  // Top domains
  const domainCounts: Record<string, number> = {};
  activeAds.forEach(a => { if (a.landingDomain) domainCounts[a.landingDomain] = (domainCounts[a.landingDomain] || 0) + 1; });
  const topDomains = Object.entries(domainCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([d]) => d);

  return {
    nicheQuery,
    snapshotDate: new Date().toISOString().split('T')[0],
    activeAdvertisers: advertisers.length,
    newAdvertisers7d: newAdvertisers.length,
    totalActiveAds: activeAds.length,
    avgRunDays: Math.round(avgRunDays),
    medianRunDays,
    adsWithVideoPct: activeAds.length > 0 ? Math.round((videoAds / activeAds.length) * 100) : 0,
    adsWithMultipleVersions: multiVersionAds,
    topCtas,
    topLandingDomains: topDomains,
  };
}

export interface AdDataForTrend {
  advertiserName: string;
  isActive?: boolean;
  runDays?: number;
  mediaType?: string;
  hasMultipleVersions?: boolean;
  cta?: string;
  landingDomain?: string;
}

// ── Internal ─────────────────────────────────────────────────────

function computeSignals(snapshot: NicheSnapshot): TrendSignals {
  const { activeAdvertisers, newAdvertisers7d, totalActiveAds, avgRunDays, adsWithVideoPct, adsWithMultipleVersions } = snapshot;

  // New advertiser score (0-40): High new-to-total ratio = emerging niche
  const newAdvertiserPct = activeAdvertisers > 0 ? (newAdvertisers7d / activeAdvertisers) * 100 : 0;
  let newAdvertiserScore: number;
  if (newAdvertiserPct > 50) newAdvertiserScore = 40;
  else if (newAdvertiserPct > 30) newAdvertiserScore = 30;
  else if (newAdvertiserPct > 15) newAdvertiserScore = 20;
  else if (newAdvertiserPct > 5) newAdvertiserScore = 10;
  else newAdvertiserScore = Math.round(newAdvertiserPct * 2);

  // Spend growth proxy (0-30): More active ads + longer runs = more spend
  // Without historical comparison, use absolute values as proxy
  let spendGrowthScore: number;
  if (totalActiveAds > 500 && avgRunDays > 30) spendGrowthScore = 30;
  else if (totalActiveAds > 200 && avgRunDays > 14) spendGrowthScore = 22;
  else if (totalActiveAds > 50 && avgRunDays > 7) spendGrowthScore = 15;
  else if (totalActiveAds > 10) spendGrowthScore = 8;
  else spendGrowthScore = Math.min(5, totalActiveAds);

  // Creative diversity (0-30): Video %, multi-version, variety
  const multiVersionPct = totalActiveAds > 0 ? (adsWithMultipleVersions / totalActiveAds) * 100 : 0;
  let creativeDiversityScore = 0;
  creativeDiversityScore += Math.min(10, Math.round(adsWithVideoPct / 10));   // up to 10 for video
  creativeDiversityScore += Math.min(10, Math.round(multiVersionPct / 5));    // up to 10 for multi-version
  creativeDiversityScore += Math.min(10, Math.round(activeAdvertisers / 5));  // up to 10 for advertiser diversity

  return {
    newAdvertiserScore,
    spendGrowthScore,
    creativeDiversityScore: Math.min(30, creativeDiversityScore),
    avgRunDays,
    advertiserCount: activeAdvertisers,
    newAdvertiserPct: Math.round(newAdvertiserPct),
    videoAdPct: adsWithVideoPct,
    multiVersionPct: Math.round(multiVersionPct),
  };
}

function classifyTrend(snapshot: NicheSnapshot, trendScore: number): TrendPhase {
  const { avgRunDays, newAdvertisers7d, activeAdvertisers, totalActiveAds } = snapshot;
  const newPct = activeAdvertisers > 0 ? (newAdvertisers7d / activeAdvertisers) * 100 : 0;

  // No activity at all
  if (totalActiveAds === 0 && activeAdvertisers === 0) return 'declining';

  // High new advertiser ratio + short run times = emerging
  if (newPct > 30 && avgRunDays < 14) return 'emerging';

  // Low activity signals = declining
  if (activeAdvertisers < 5 && newPct < 5) return 'declining';
  if (trendScore < 25 && newPct < 5) return 'declining';

  // Strong score or high activity with moderate run times = growing
  if (trendScore > 50 && avgRunDays < 60) return 'growing';
  if (trendScore >= 70) return 'growing';

  // Stable advertisers + long-running ads = mature
  if (avgRunDays > 60 && newPct < 10) return 'mature';

  // Default based on score
  if (trendScore >= 40) return 'mature';
  return 'declining';
}

function generateRecommendation(phase: TrendPhase, snapshot: NicheSnapshot, score: number): string {
  switch (phase) {
    case 'emerging':
      return `🚀 Emerging niche (score: ${score}). ${snapshot.newAdvertisers7d} new advertisers in 7 days with avg ${snapshot.avgRunDays}d run time. First-mover advantage — build fast and capture early demand.`;
    case 'growing':
      return `📈 Growing niche (score: ${score}). ${snapshot.activeAdvertisers} active advertisers, ${snapshot.totalActiveAds} active ads. Enter with differentiation — the market is proven but not saturated.`;
    case 'mature':
      return `🏢 Mature niche (score: ${score}). Avg run time ${snapshot.avgRunDays}d indicates proven demand. Compete on features, price, or niche positioning.`;
    case 'declining':
      return `📉 Declining niche (score: ${score}). Few new advertisers (${snapshot.newAdvertisers7d}) and low activity. Consider pivoting or avoiding this space.`;
  }
}
