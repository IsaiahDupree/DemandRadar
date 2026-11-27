import { NextRequest, NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth/access';

/**
 * GET /api/ads/sessions
 *
 * Scrape session history — shows all past scrape runs with counts and timing.
 *
 * Query params:
 *   query        - Filter by scrape query (partial match)
 *   scrapedBy    - Filter by scraper type: safari | playwright | api | manual
 *   dateFrom     - Start date (YYYY-MM-DD)
 *   dateTo       - End date (YYYY-MM-DD)
 *   sortBy       - Sort field: created_at | ads_extracted | ads_new | duration_ms (default: created_at)
 *   sortDir      - Sort direction: asc | desc (default: desc)
 *   limit        - Results per page (default 50, max 200)
 *   offset       - Pagination offset (default 0)
 */
export async function GET(request: NextRequest) {
  try {
    const access = await requireApiUser('admin');
    if (access.response) return access.response;
    const { supabase } = access;
    const params = request.nextUrl.searchParams;
    const query = params.get('query');
    const scrapedBy = params.get('scrapedBy');
    const dateFrom = params.get('dateFrom');
    const dateTo = params.get('dateTo');
    const sortBy = params.get('sortBy') || 'created_at';
    const sortDir = params.get('sortDir') === 'asc' ? true : false;
    const limit = Math.max(1, Math.min(parseInt(params.get('limit') || '50') || 50, 200));
    const offset = Math.max(0, parseInt(params.get('offset') || '0') || 0);

    let dbQuery = supabase
      .from('ad_scrape_sessions')
      .select('id, query, country, total_results, ads_extracted, ads_new, ads_updated, scraped_by, duration_ms, created_at', { count: 'exact' });

    if (query) dbQuery = dbQuery.ilike('query', `%${query}%`);
    if (scrapedBy) dbQuery = dbQuery.eq('scraped_by', scrapedBy);
    if (dateFrom) dbQuery = dbQuery.gte('created_at', `${dateFrom}T00:00:00Z`);
    if (dateTo) dbQuery = dbQuery.lte('created_at', `${dateTo}T23:59:59Z`);

    const validSortFields = ['created_at', 'ads_extracted', 'ads_new', 'duration_ms', 'total_results'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'created_at';

    dbQuery = dbQuery
      .order(sortField, { ascending: sortDir, nullsFirst: false })
      .range(offset, offset + limit - 1);

    const { data, error, count } = await dbQuery;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      sessions: data || [],
      total: count || 0,
      limit,
      offset,
      hasMore: (count || 0) > offset + limit,
      filters: { query, scrapedBy, dateFrom, dateTo },
    });
  } catch (error) {
    console.error('Sessions API error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 }
    );
  }
}
