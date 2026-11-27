import { NextRequest, NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/auth/access';

/**
 * GET /api/ads/winners
 *
 * Query winning ads sorted by win_score. Supports filtering and pagination.
 *
 * Query params:
 *   minScore     - Minimum win score (0-100, default 0)
 *   maxScore     - Maximum win score (0-100)
 *   runPhase     - Filter by phase: testing | promising | winner | evergreen
 *   mediaType    - Filter by media: image | video | carousel | unknown
 *   advertiser   - Filter by advertiser name (partial match)
 *   domain       - Filter by landing domain (partial match)
 *   isActive     - Filter by active status: true | false
 *   query        - Search in creative_text and headline
 *   sortBy       - Sort field: win_score | run_days | first_seen | created_at (default: win_score)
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
    const minScore = parseInt(params.get('minScore') || '0') || 0;
    const maxScore = params.get('maxScore') ? parseInt(params.get('maxScore')!) : undefined;
    const runPhase = params.get('runPhase');
    const mediaType = params.get('mediaType');
    const advertiser = params.get('advertiser');
    const domain = params.get('domain');
    const isActive = params.get('isActive');
    const query = params.get('query');
    const sortBy = params.get('sortBy') || 'win_score';
    const sortDir = params.get('sortDir') === 'asc' ? true : false;
    const limit = Math.max(1, Math.min(parseInt(params.get('limit') || '50') || 50, 200));
    const offset = Math.max(0, parseInt(params.get('offset') || '0') || 0);

    let dbQuery = supabase
      .from('ad_creatives')
      .select('id, advertiser_name, creative_text, headline, description, cta, landing_url, landing_domain, first_seen, is_active, media_type, image_url, video_url, win_score, run_days, run_phase, platform_count, has_multiple_versions, library_id', { count: 'exact' })
      .gte('win_score', minScore);

    if (maxScore !== undefined) dbQuery = dbQuery.lte('win_score', maxScore);
    if (runPhase) dbQuery = dbQuery.eq('run_phase', runPhase);
    if (mediaType) dbQuery = dbQuery.eq('media_type', mediaType);
    if (advertiser) dbQuery = dbQuery.ilike('advertiser_name', `%${advertiser}%`);
    if (domain) dbQuery = dbQuery.ilike('landing_domain', `%${domain}%`);
    if (isActive === 'true') dbQuery = dbQuery.eq('is_active', true);
    if (isActive === 'false') dbQuery = dbQuery.eq('is_active', false);
    if (query) {
      dbQuery = dbQuery.or(`creative_text.ilike.%${query}%,headline.ilike.%${query}%`);
    }

    // Validate sort field
    const validSortFields = ['win_score', 'run_days', 'first_seen', 'created_at'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'win_score';

    dbQuery = dbQuery
      .order(sortField, { ascending: sortDir, nullsFirst: false })
      .range(offset, offset + limit - 1);

    const { data, error, count } = await dbQuery;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ads: data || [],
      total: count || 0,
      limit,
      offset,
      hasMore: (count || 0) > offset + limit,
      filters: { minScore, maxScore, runPhase, mediaType, advertiser, domain, isActive, query },
    });
  } catch (error) {
    console.error('Winners API error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 }
    );
  }
}
