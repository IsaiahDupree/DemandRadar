import { NextRequest, NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth/access';

/**
 * GET /api/ads/advertisers
 *
 * Top advertisers leaderboard. Returns deduplicated advertiser profiles
 * with ad counts, sorted by active ads or total ads.
 *
 * Query params:
 *   name         - Search by advertiser name (partial match)
 *   niche        - Filter advertisers seen in a specific niche query
 *   minAds       - Minimum total_ads_seen (default 0)
 *   sortBy       - Sort field: active_ads_count | total_ads_seen | last_seen_at (default: active_ads_count)
 *   sortDir      - Sort direction: asc | desc (default: desc)
 *   limit        - Results per page (default 50, max 200)
 *   offset       - Pagination offset (default 0)
 */
export async function GET(request: NextRequest) {
  try {
    const access = await requireApiUser();
    if (access.response) return access.response;
    const { supabase } = access;
    const params = request.nextUrl.searchParams;
    const name = params.get('name');
    const niche = params.get('niche');
    const minAds = parseInt(params.get('minAds') || '0') || 0;
    const sortBy = params.get('sortBy') || 'active_ads_count';
    const sortDir = params.get('sortDir') === 'asc' ? true : false;
    const limit = Math.max(1, Math.min(parseInt(params.get('limit') || '50') || 50, 200));
    const offset = Math.max(0, parseInt(params.get('offset') || '0') || 0);

    let dbQuery = supabase
      .from('advertiser_profiles')
      .select('id, name, page_slug, profile_url, total_ads_seen, active_ads_count, last_seen_at', { count: 'exact' })
      .gte('total_ads_seen', minAds);

    if (name) dbQuery = dbQuery.ilike('name', `%${name}%`);
    if (niche) dbQuery = dbQuery.contains('niches', [niche]);

    const validSortFields = ['active_ads_count', 'total_ads_seen', 'last_seen_at', 'first_seen_at', 'name'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'active_ads_count';

    dbQuery = dbQuery
      .order(sortField, { ascending: sortDir, nullsFirst: false })
      .range(offset, offset + limit - 1);

    const { data, error, count } = await dbQuery;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      advertisers: data || [],
      total: count || 0,
      limit,
      offset,
      hasMore: (count || 0) > offset + limit,
      filters: { name, niche, minAds },
    });
  } catch (error) {
    console.error('Advertisers API error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 }
    );
  }
}
