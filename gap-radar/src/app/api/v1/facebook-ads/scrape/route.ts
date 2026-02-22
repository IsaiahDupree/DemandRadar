import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateAPIRequest,
  addRateLimitHeaders,
  logAPIRequest,
} from '@/lib/api-auth';
import { scrapeAdLibrary, BrowserEngine, ScraperOptions } from '@/lib/collectors/playwright-ad-scraper';
import { AdLibraryFilters } from '@/lib/collectors/ad-library-scraper';

/**
 * POST /api/v1/facebook-ads/scrape
 *
 * Programmatically launches a real browser (Chromium, Firefox, or WebKit/Safari),
 * navigates to Facebook Ad Library with all specified filters, scrolls to load ads,
 * and returns fully structured ad data — no manual steps required.
 *
 * Request body (JSON):
 * {
 *   query:        string   (required unless pageId provided)
 *   country:      string   ISO code, default "US"
 *   status:       "active" | "inactive" | "all"
 *   media:        "all" | "image" | "video" | "meme"
 *   platforms:    string[] e.g. ["facebook","instagram"]
 *   language:     string   e.g. "en"
 *   startDateMin: string   "YYYY-MM-DD"
 *   startDateMax: string   "YYYY-MM-DD"
 *   adType:       "all" | "political_and_issue_ads" | "housing" | "employment" | "credit"
 *   pageId:       string   specific advertiser Page ID
 *   browser:      "chromium" | "firefox" | "webkit"   default "chromium"
 *   scrollPasses: number   default 3
 *   headless:     boolean  default true
 *   maxAds:       number   default 100
 * }
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();

  const auth = await authenticateAPIRequest(request);
  if (!auth.success) {
    return withCors(auth.response);
  }

  const { context } = auth;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return withCors(NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }));
  }

  const query = (body.query as string) || '';
  const pageId = (body.pageId as string) || undefined;

  if (!query && !pageId) {
    return withCors(NextResponse.json(
      { error: 'Body field "query" or "pageId" is required' },
      { status: 400 }
    ));
  }

  // Build filter object from body
  const filters: AdLibraryFilters = {
    query,
    country: (body.country as string) || 'US',
    activeStatus: (body.status as 'active' | 'inactive' | 'all') || 'active',
    mediaType: (body.media as 'all' | 'image' | 'video' | 'meme') || 'all',
    platforms: Array.isArray(body.platforms)
      ? body.platforms as ('facebook' | 'instagram' | 'messenger' | 'audience_network')[]
      : undefined,
    language: (body.language as string) || undefined,
    contentLanguages: Array.isArray(body.contentLanguages) ? body.contentLanguages as string[] : undefined,
    startDateMin: (body.startDateMin as string) || undefined,
    startDateMax: (body.startDateMax as string) || undefined,
    adType: (body.adType as 'all' | 'political_and_issue_ads' | 'housing' | 'employment' | 'credit') || 'all',
    pageId,
    searchType: (body.searchType as 'keyword_unordered' | 'keyword_exact_phrase' | 'page_id') || undefined,
    sortMode: (body.sortMode as 'relevancy_monthly_grouped' | 'total_impressions' | 'start_date') || undefined,
    sortDirection: (body.sortDirection as 'asc' | 'desc') || undefined,
  };

  // Scraper options
  const scraperOptions: ScraperOptions = {
    browser: (body.browser as BrowserEngine) || 'chromium',
    scrollPasses: typeof body.scrollPasses === 'number' ? body.scrollPasses : 3,
    headless: body.headless !== false,
    maxAds: typeof body.maxAds === 'number' ? Math.min(body.maxAds, 500) : 100,
  };

  try {
    const result = await scrapeAdLibrary(filters, scraperOptions);

    const response = NextResponse.json({
      success: true,
      query: result.query,
      country: result.country,
      browser: result.browser,
      totalResultsText: result.totalResultsText,
      totalResultsCount: result.totalResultsCount,
      adsExtracted: result.ads.length,
      ads: result.ads,
      scrapedAt: result.scrapedAt,
      durationMs: result.durationMs,
      scrollPassesCompleted: result.scrollPassesCompleted,
      pageUrl: result.pageUrl,
      filters: result.filters,
    });

    addRateLimitHeaders(response, context.rateLimit);
    await logAPIRequest(context, request, response, startTime);
    return withCors(response);
  } catch (err) {
    console.error('[facebook-ads/scrape] Playwright error:', err);
    const response = NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Scrape failed',
        hint: 'Ensure Playwright browsers are installed: npx playwright install chromium',
      },
      { status: 502 }
    );
    await logAPIRequest(context, request, response, startTime);
    return withCors(response);
  }
}

function withCors(response: NextResponse): NextResponse {
  Object.entries(CORS_HEADERS).forEach(([k, v]) => response.headers.set(k, v));
  return response;
}
