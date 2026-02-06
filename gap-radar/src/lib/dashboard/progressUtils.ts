/**
 * Utility functions for transforming demand snapshot data
 * into ProgressTracker component format
 */

interface DemandSnapshot {
  id: string;
  week_start: string;
  demand_score: number;
  demand_score_change: number;
  opportunity_score: number;
  message_market_fit_score: number;
  trend: 'up' | 'down' | 'stable';
  ad_signals?: {
    new_advertisers?: number;
    avg_longevity_days?: number;
  };
  search_signals?: {
    volume_change_pct?: number;
  };
}

export interface ProgressDataPoint {
  id: string;
  date: string;
  opportunityScore: number;
  demandScore: number;
  saturationScore: number;
  milestone: string | null;
}

export interface Insight {
  id: string;
  date: string;
  type: 'positive' | 'warning' | 'info';
  message: string;
}

/**
 * Transform demand snapshots into ProgressTracker format
 */
export function transformSnapshotsToProgress(
  snapshots: DemandSnapshot[]
): ProgressDataPoint[] {
  return snapshots.map((snapshot, index) => {
    // Calculate saturation score (inverse of opportunity for now)
    const saturationScore = Math.max(0, 100 - snapshot.opportunity_score);

    // Detect milestones based on significant changes
    let milestone: string | null = null;

    if (index < snapshots.length - 1) {
      const nextSnapshot = snapshots[index + 1];
      const scoreChange = snapshot.demand_score - nextSnapshot.demand_score;

      // Milestone if score changed by 20+ points
      if (Math.abs(scoreChange) >= 20) {
        if (scoreChange > 0) {
          milestone = `Demand surge: +${scoreChange} points`;
        } else {
          milestone = `Demand drop: ${scoreChange} points`;
        }
      }

      // Milestone if opportunity crossed threshold
      if (snapshot.opportunity_score >= 80 && nextSnapshot.opportunity_score < 80) {
        milestone = 'High opportunity threshold reached';
      }

      // Milestone if new market entrants
      if (snapshot.ad_signals?.new_advertisers && snapshot.ad_signals.new_advertisers >= 10) {
        milestone = `${snapshot.ad_signals.new_advertisers} new competitors entered market`;
      }
    }

    return {
      id: snapshot.id,
      date: snapshot.week_start,
      opportunityScore: snapshot.opportunity_score,
      demandScore: snapshot.demand_score,
      saturationScore,
      milestone,
    };
  });
}

/**
 * Generate insights from demand snapshots
 */
export function generateInsights(snapshots: DemandSnapshot[]): Insight[] {
  const insights: Insight[] = [];

  if (snapshots.length === 0) return insights;

  const latestSnapshot = snapshots[0];
  const previousSnapshot = snapshots.length > 1 ? snapshots[1] : null;

  // Trend insight
  if (latestSnapshot.trend === 'up') {
    insights.push({
      id: `insight-trend-${latestSnapshot.id}`,
      date: new Date(latestSnapshot.week_start).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      type: 'positive',
      message: `Demand is trending upward with a ${latestSnapshot.demand_score_change > 0 ? '+' : ''}${latestSnapshot.demand_score_change} point increase this week.`,
    });
  } else if (latestSnapshot.trend === 'down') {
    insights.push({
      id: `insight-trend-${latestSnapshot.id}`,
      date: new Date(latestSnapshot.week_start).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      type: 'warning',
      message: `Demand is declining. Down ${Math.abs(latestSnapshot.demand_score_change)} points this week. Consider refreshing your messaging.`,
    });
  }

  // High opportunity insight
  if (latestSnapshot.opportunity_score >= 80) {
    insights.push({
      id: `insight-opportunity-${latestSnapshot.id}`,
      date: new Date(latestSnapshot.week_start).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      type: 'positive',
      message: `Strong opportunity detected! Score of ${latestSnapshot.opportunity_score}/100 suggests this is a great time to enter or expand.`,
    });
  }

  // New competitors insight
  if (latestSnapshot.ad_signals?.new_advertisers && latestSnapshot.ad_signals.new_advertisers >= 5) {
    insights.push({
      id: `insight-competitors-${latestSnapshot.id}`,
      date: new Date(latestSnapshot.week_start).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      type: 'info',
      message: `${latestSnapshot.ad_signals.new_advertisers} new advertisers started campaigns this week. Market is getting more competitive.`,
    });
  }

  // Message-market fit insight
  if (latestSnapshot.message_market_fit_score >= 75) {
    insights.push({
      id: `insight-mmf-${latestSnapshot.id}`,
      date: new Date(latestSnapshot.week_start).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      type: 'positive',
      message: `Your messaging resonates well with the market (${latestSnapshot.message_market_fit_score}/100 fit score).`,
    });
  } else if (latestSnapshot.message_market_fit_score < 50) {
    insights.push({
      id: `insight-mmf-low-${latestSnapshot.id}`,
      date: new Date(latestSnapshot.week_start).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      type: 'warning',
      message: `Message-market fit is low (${latestSnapshot.message_market_fit_score}/100). Consider testing new angles or value propositions.`,
    });
  }

  // Search volume change insight
  if (latestSnapshot.search_signals?.volume_change_pct) {
    const volumeChange = latestSnapshot.search_signals.volume_change_pct;
    if (volumeChange >= 25) {
      insights.push({
        id: `insight-search-${latestSnapshot.id}`,
        date: new Date(latestSnapshot.week_start).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        type: 'positive',
        message: `Search interest surged by ${volumeChange.toFixed(0)}% this week. Capitalize on this momentum!`,
      });
    } else if (volumeChange <= -25) {
      insights.push({
        id: `insight-search-drop-${latestSnapshot.id}`,
        date: new Date(latestSnapshot.week_start).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        type: 'warning',
        message: `Search interest dropped by ${Math.abs(volumeChange).toFixed(0)}% this week. May indicate seasonal shift or declining interest.`,
      });
    }
  }

  // Comparison with previous week
  if (previousSnapshot) {
    const opportunityChange = latestSnapshot.opportunity_score - previousSnapshot.opportunity_score;
    if (opportunityChange >= 15) {
      insights.push({
        id: `insight-opp-increase-${latestSnapshot.id}`,
        date: new Date(latestSnapshot.week_start).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        type: 'positive',
        message: `Opportunity score jumped ${opportunityChange} points from last week. Window is opening!`,
      });
    } else if (opportunityChange <= -15) {
      insights.push({
        id: `insight-opp-decrease-${latestSnapshot.id}`,
        date: new Date(latestSnapshot.week_start).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        type: 'warning',
        message: `Opportunity score decreased by ${Math.abs(opportunityChange)} points. Market may be saturating.`,
      });
    }
  }

  // Return most recent insights first
  return insights.slice(0, 5);
}
