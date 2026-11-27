import { NextRequest, NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth/access';

/**
 * GET /api/ads/trends
 *
 * Query niche trend snapshots. Supports filtering by niche, phase, and date range.
 *
 * Query params:
 *   niche        - Filter by niche query (exact or partial match)
 *   phase        - Filter by trend phase: emerging | growing | mature | declining
 *   minScore     - Minimum trend score (0-100)
 *   dateFrom     - Start date (YYYY-MM-DD)
 *   dateTo       - End date (YYYY-MM-DD)
 *   sortBy       - Sort field: trend_score | snapshot_date | active_advertisers (default: snapshot_date)
 *   sortDir      - Sort direction: asc | desc (default: desc)
 *   limit        - Results per page (default 50, max 200)
 *   offset       - Pagination offset (default 0)
 *   history      - If "true" and niche is set, return full history for that niche
 */
export async function GET(request: NextRequest) {
  try {
    const access = await requireApiUser();
    if (access.response) return access.response;
    const { supabase } = access;
    const params = request.nextUrl.searchParams;
    const niche = params.get('niche');
    const phase = params.get('phase');
    const minScore = params.get('minScore') ? parseInt(params.get('minScore')!) : undefined;
    const dateFrom = params.get('dateFrom');
    const dateTo = params.get('dateTo');
    const sortBy = params.get('sortBy') || 'snapshot_date';
    const sortDir = params.get('sortDir') === 'asc' ? true : false;
    const limit = Math.max(1, Math.min(parseInt(params.get('limit') || '50') || 50, 200));
    const offset = Math.max(0, parseInt(params.get('offset') || '0') || 0);
    const history = params.get('history') === 'true';

    let dbQuery = supabase
      .from('niche_trends')
      .select('id, niche_query, snapshot_date, active_advertisers, new_advertisers_7d, total_active_ads, avg_run_days, ads_with_video_pct, trend_score, trend_phase, top_ctas, top_landing_domains', { count: 'exact' });

    if (niche) {
      if (history) {
        dbQuery = dbQuery.eq('niche_query', niche);
      } else {
        dbQuery = dbQuery.ilike('niche_query', `%${niche}%`);
      }
    }
    if (phase) dbQuery = dbQuery.eq('trend_phase', phase);
    if (minScore !== undefined) dbQuery = dbQuery.gte('trend_score', minScore);
    if (dateFrom) dbQuery = dbQuery.gte('snapshot_date', dateFrom);
    if (dateTo) dbQuery = dbQuery.lte('snapshot_date', dateTo);

    const validSortFields = ['trend_score', 'snapshot_date', 'active_advertisers', 'total_active_ads', 'avg_run_days'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'snapshot_date';

    dbQuery = dbQuery
      .order(sortField, { ascending: sortDir, nullsFirst: false })
      .range(offset, offset + limit - 1);

    const { data, error, count } = await dbQuery;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // If history mode, also compute deltas between consecutive snapshots
    let trendHistory = data || [];
    if (history && trendHistory.length > 1) {
      trendHistory = trendHistory.map((snapshot, i) => {
        if (i === trendHistory.length - 1) return { ...snapshot, delta: null };
        const prev = trendHistory[i + 1]; // sorted desc, so i+1 is older
        return {
          ...snapshot,
          delta: {
            advertiserChange: (snapshot.active_advertisers || 0) - (prev.active_advertisers || 0),
            adCountChange: (snapshot.total_active_ads || 0) - (prev.total_active_ads || 0),
            scoreChange: (snapshot.trend_score || 0) - (prev.trend_score || 0),
            avgRunDaysChange: Math.round((snapshot.avg_run_days || 0) - (prev.avg_run_days || 0)),
          },
        };
      });
    }

    return NextResponse.json({
      trends: trendHistory,
      total: count || 0,
      limit,
      offset,
      hasMore: (count || 0) > offset + limit,
      filters: { niche, phase, minScore, dateFrom, dateTo },
    });
  } catch (error) {
    console.error('Trends API error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 }
    );
  }
}
