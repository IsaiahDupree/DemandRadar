import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateAPIRequest,
  addRateLimitHeaders,
  logAPIRequest,
} from '@/lib/api-auth';
import {
  buildAdLibraryUrl,
  parseScrapedData,
  convertToMetaAds,
  AD_LIBRARY_COUNTRIES,
  AD_LIBRARY_LANGUAGES,
  AdLibraryFilters,
} from '@/lib/collectors/ad-library-scraper';
import { collectMetaAds } from '@/lib/collectors/meta';

/**
 * GET /api/v1/facebook-ads
 *
 * Unified Facebook Ad Library endpoint — API-key authenticated, CORS-enabled.
 * Returns the Ad Library URL + browser extraction script for all filter combos,
 * OR live Meta API results when META_AD_LIBRARY_ACCESS=true.
 *
 * Query Parameters:
 *   q            - Search keyword (required unless pageId provided)
 *   country      - ISO country code, default: US
 *   status       - active | inactive | all, default: active
 *   media        - all | image | video | meme, default: all
 *   platforms    - comma-separated: facebook,instagram,messenger,audience_network
 *   language     - ISO language code: en, es, fr, de, etc.
 *   startDateMin - YYYY-MM-DD
 *   startDateMax - YYYY-MM-DD
 *   adType       - all | political_and_issue_ads | housing | employment | credit
 *   pageId       - Specific advertiser Facebook Page ID
 *   mode         - url_only | live | scrape_result (default: url_only)
 *
 * POST /api/v1/facebook-ads
 *   Body: { rawData: <output from extraction script> }
 *   Returns: structured MetaAd[] from scraped browser data
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Api-Key',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  const startTime = Date.now();

  const auth = await authenticateAPIRequest(request);
  if (!auth.success) {
    return withCors(auth.response);
  }

  const { context } = auth;
  const sp = request.nextUrl.searchParams;

  const query = sp.get('q') || '';
  const country = sp.get('country') || 'US';
  const activeStatus = (sp.get('status') || 'active') as 'active' | 'inactive' | 'all';
  const mediaType = (sp.get('media') || 'all') as 'all' | 'image' | 'video' | 'meme';
  const platformsParam = sp.get('platforms');
  const language = sp.get('language') || undefined;
  const startDateMin = sp.get('startDateMin') || undefined;
  const startDateMax = sp.get('startDateMax') || undefined;
  const adType = (sp.get('adType') || 'all') as 'all' | 'political_and_issue_ads' | 'housing' | 'employment' | 'credit';
  const pageId = sp.get('pageId') || undefined;
  const mode = sp.get('mode') || 'url_only';

  if (!query && !pageId) {
    const response = NextResponse.json(
      {
        error: 'Query parameter "q" or "pageId" is required',
        availableFilters: {
          q: 'Search keyword',
          country: AD_LIBRARY_COUNTRIES.map(c => c.code),
          status: ['active', 'inactive', 'all'],
          media: ['all', 'image', 'video', 'meme'],
          platforms: ['facebook', 'instagram', 'messenger', 'audience_network'],
          language: AD_LIBRARY_LANGUAGES.map(l => l.code),
          startDateMin: 'YYYY-MM-DD',
          startDateMax: 'YYYY-MM-DD',
          adType: ['all', 'political_and_issue_ads', 'housing', 'employment', 'credit'],
          pageId: 'Specific advertiser Facebook Page ID',
          mode: ['url_only', 'live', 'scrape_result'],
        },
      },
      { status: 400 }
    );
    return withCors(response);
  }

  const platforms = platformsParam
    ? (platformsParam.split(',').filter(p =>
        ['facebook', 'instagram', 'messenger', 'audience_network'].includes(p)
      ) as ('facebook' | 'instagram' | 'messenger' | 'audience_network')[])
    : undefined;

  const filters: AdLibraryFilters = {
    query,
    country,
    activeStatus,
    mediaType,
    platforms,
    language,
    startDateMin,
    startDateMax,
    adType,
    pageId,
  };

  const adLibraryUrl = buildAdLibraryUrl(filters);

  // Mode: live — call Meta Graph API directly (requires ads_archive permission)
  if (mode === 'live') {
    try {
      const ads = await collectMetaAds(query, [], country, {
        filterLowImpressions: false,
        minRunDays: 0,
      });

      const response = NextResponse.json({
        mode: 'live',
        query,
        country,
        filters: buildFilterSummary(filters),
        count: ads.length,
        ads,
        adLibraryUrl,
        note: process.env.META_AD_LIBRARY_ACCESS !== 'true'
          ? 'META_AD_LIBRARY_ACCESS is false — results are mock data. Set to true after Facebook App Review approval.'
          : undefined,
      });
      addRateLimitHeaders(response, context.rateLimit);
      await logAPIRequest(context, request, response, startTime);
      return withCors(response);
    } catch (err) {
      const response = NextResponse.json(
        { error: err instanceof Error ? err.message : 'Meta API error' },
        { status: 502 }
      );
      await logAPIRequest(context, request, response, startTime);
      return withCors(response);
    }
  }

  // Mode: url_only — return URL + extraction script for browser/Safari automation
  const extractionScript = buildExtractionScript(query, country);

  const response = NextResponse.json({
    mode: 'url_only',
    query,
    country,
    filters: buildFilterSummary(filters),
    adLibraryUrl,
    extractionScript,
    safariAutomationScript: buildSafariScript(adLibraryUrl, request.nextUrl.origin),
    instructions: [
      '1. Open adLibraryUrl in Safari (or any browser)',
      '2. Scroll to load more ads',
      '3. Open DevTools console (Cmd+Option+C in Safari)',
      '4. Paste and run extractionScript',
      '5. Copy the returned JSON',
      '6. POST { rawData: <JSON> } to /api/v1/facebook-ads with your API key',
      '   OR use safariAutomationScript to automate steps 1-6 via AppleScript',
    ],
  });

  addRateLimitHeaders(response, context.rateLimit);
  await logAPIRequest(context, request, response, startTime);
  return withCors(response);
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();

  const auth = await authenticateAPIRequest(request);
  if (!auth.success) {
    return withCors(auth.response);
  }

  const { context } = auth;

  try {
    const body = await request.json();
    const { rawData } = body;

    if (!rawData) {
      const response = NextResponse.json(
        { error: 'rawData is required. Run the extractionScript in the browser console and POST the result here.' },
        { status: 400 }
      );
      return withCors(response);
    }

    const scrapedAds = parseScrapedData(rawData);
    const metaAds = convertToMetaAds(scrapedAds);

    const response = NextResponse.json({
      success: true,
      query: rawData.query,
      country: rawData.country,
      totalResults: parseInt(rawData.totalResults) || 0,
      adsExtracted: metaAds.length,
      ads: metaAds,
      scrapedAt: rawData.scrapedAt,
    });

    addRateLimitHeaders(response, context.rateLimit);
    await logAPIRequest(context, request, response, startTime);
    return withCors(response);
  } catch (err) {
    console.error('facebook-ads POST error:', err);
    const response = NextResponse.json(
      { error: err instanceof Error ? err.message : 'Parse failed' },
      { status: 500 }
    );
    await logAPIRequest(context, request, response, startTime);
    return withCors(response);
  }
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function withCors(response: NextResponse): NextResponse {
  Object.entries(CORS_HEADERS).forEach(([k, v]) => response.headers.set(k, v));
  return response;
}

function buildFilterSummary(f: AdLibraryFilters) {
  return {
    query: f.query,
    country: f.country || 'US',
    status: f.activeStatus || 'active',
    media: f.mediaType || 'all',
    platforms: f.platforms || 'all',
    language: f.language || 'all',
    dateRange: f.startDateMin || f.startDateMax
      ? { min: f.startDateMin, max: f.startDateMax }
      : 'all',
    adType: f.adType || 'all',
    pageId: f.pageId || null,
  };
}

function buildExtractionScript(query: string, country: string): string {
  return `(function() {
  var bodyText = document.body.innerText;
  var libraryIds = (bodyText.match(/Library ID:\\s*\\d+/g) || []).map(function(m) { return m.replace('Library ID:', '').trim(); });
  var startDates = (bodyText.match(/Started running on\\s+[A-Za-z]+ \\d+, \\d+/g) || []).map(function(m) { return m.replace('Started running on', '').trim(); });
  var lines = bodyText.split('\\n');
  var advertisers = [];
  for (var i = 0; i < lines.length; i++) {
    if (lines[i].trim() === 'Sponsored' && i > 0) {
      var name = lines[i-1].trim();
      if (name.length > 1 && name.length < 80 && name.indexOf('See ad') === -1 && name.indexOf('results') === -1) advertisers.push(name);
    }
  }
  advertisers = advertisers.filter(function(v, i, a) { return a.indexOf(v) === i; });
  var adCopyPattern = /Sponsored\\n([\\s\\S]*?)(?=Library ID:|Started running|$)/g;
  var copies = []; var match;
  while ((match = adCopyPattern.exec(bodyText)) !== null) {
    var block = match[1].trim();
    if (block.length > 10 && block.length < 2000) copies.push(block);
  }
  var activeStatuses = (bodyText.match(/\\n(Active|Inactive)\\n/g) || []).map(function(s) { return s.trim(); });
  var ctaTerms = ['Shop now','Shop Now','Learn more','Learn More','Sign up','Sign Up','Get offer','Get Offer','Book now','Book Now','Download','Contact us','Contact Us','Apply now','Apply Now','Subscribe','Order now','Order Now'];
  var ctaResults = []; var allDS = document.querySelectorAll('div, span');
  for (var d = 0; d < allDS.length; d++) {
    var txt = (allDS[d].innerText || '').trim();
    if (txt.length > 2 && txt.length < 30 && ctaTerms.indexOf(txt) !== -1 && (ctaResults.length === 0 || ctaResults[ctaResults.length-1] !== txt)) ctaResults.push(txt);
  }
  var adLinks = []; var anchors = document.querySelectorAll('a[href*="l.facebook.com"], a[href*="fb.me"]');
  for (var a = 0; a < anchors.length; a++) { var href = anchors[a].href; if (href && href.indexOf('ads/library') === -1) adLinks.push(href); }
  return JSON.stringify({
    query: '${query}',
    country: '${country}',
    totalResults: (bodyText.match(/~?([\\d,]+)\\s+results?/i) || ['','0'])[1],
    libraryIds: libraryIds.slice(0, 100),
    startDates: startDates.slice(0, 100),
    advertisers: advertisers.slice(0, 100),
    sampleAdCopy: copies.slice(0, 100),
    activeStatuses: activeStatuses.slice(0, 100),
    ctaButtons: ctaResults.slice(0, 100),
    landingLinks: adLinks.slice(0, 100),
    scrapedAt: new Date().toISOString()
  });
})();`;
}

function buildSafariScript(adLibraryUrl: string, apiBase: string): string {
  return `-- AppleScript: DemandRadar Facebook Ad Scraper
-- Requires: Safari with "Allow JavaScript from Apple Events" enabled
--   (Safari > Develop menu > Allow JavaScript from Apple Events)
-- Usage: Open Script Editor, paste this script, click Run

set apiKey to "YOUR_API_KEY_HERE"
set adLibraryURL to "${adLibraryUrl}"
set apiEndpoint to "${apiBase}/api/v1/facebook-ads"

-- Step 1: Open Facebook Ad Library in Safari
tell application "Safari"
  activate
  open location adLibraryURL
  delay 6 -- wait for page to load
  
  -- Step 2: Scroll to load more ads (repeat to load more)
  repeat 3 times
    do JavaScript "window.scrollTo(0, document.body.scrollHeight);" in document 1
    delay 2.5
  end repeat
  
  delay 1
  
  -- Step 3: Run extraction script
  set extractionScript to "(function() {
  var bodyText = document.body.innerText;
  var libraryIds = (bodyText.match(/Library ID:\\\\s*\\\\d+/g) || []).map(function(m) { return m.replace('Library ID:', '').trim(); });
  var startDates = (bodyText.match(/Started running on\\\\s+[A-Za-z]+ \\\\d+, \\\\d+/g) || []).map(function(m) { return m.replace('Started running on', '').trim(); });
  var lines = bodyText.split('\\\\n');
  var advertisers = [];
  for (var i = 0; i < lines.length; i++) {
    if (lines[i].trim() === 'Sponsored' && i > 0) {
      var name = lines[i-1].trim();
      if (name.length > 1 && name.length < 80 && name.indexOf('See ad') === -1 && name.indexOf('results') === -1) advertisers.push(name);
    }
  }
  advertisers = advertisers.filter(function(v, i, a) { return a.indexOf(v) === i; });
  var adCopyPattern = /Sponsored\\\\n([\\\\s\\\\S]*?)(?=Library ID:|Started running|$)/g;
  var copies = []; var match;
  while ((match = adCopyPattern.exec(bodyText)) !== null) {
    var block = match[1].trim();
    if (block.length > 10 && block.length < 2000) copies.push(block);
  }
  var activeStatuses = (bodyText.match(/\\\\n(Active|Inactive)\\\\n/g) || []).map(function(s) { return s.trim(); });
  var ctaTerms = ['Shop now','Shop Now','Learn more','Learn More','Sign up','Sign Up','Get offer','Get Offer','Book now','Book Now','Download','Contact us','Contact Us','Apply now','Apply Now','Subscribe','Order now','Order Now'];
  var ctaResults = []; var allDS = document.querySelectorAll('div, span');
  for (var d = 0; d < allDS.length; d++) {
    var txt = (allDS[d].innerText || '').trim();
    if (txt.length > 2 && txt.length < 30 && ctaTerms.indexOf(txt) !== -1 && (ctaResults.length === 0 || ctaResults[ctaResults.length-1] !== txt)) ctaResults.push(txt);
  }
  var adLinks = []; var anchors = document.querySelectorAll('a[href*=\\\"l.facebook.com\\\"], a[href*=\\\"fb.me\\\"]');
  for (var a = 0; a < anchors.length; a++) { var href = anchors[a].href; if (href && href.indexOf('ads/library') === -1) adLinks.push(href); }
  return JSON.stringify({
    query: document.title,
    country: 'US',
    totalResults: (bodyText.match(/~?([\\\\d,]+)\\\\s+results?/i) || ['','0'])[1],
    libraryIds: libraryIds.slice(0, 100),
    startDates: startDates.slice(0, 100),
    advertisers: advertisers.slice(0, 100),
    sampleAdCopy: copies.slice(0, 100),
    activeStatuses: activeStatuses.slice(0, 100),
    ctaButtons: ctaResults.slice(0, 100),
    landingLinks: adLinks.slice(0, 100),
    scrapedAt: new Date().toISOString()
  });
})();"
  
  set rawJSON to do JavaScript extractionScript in document 1
end tell

-- Step 4: POST results to DemandRadar API
set tmpFile to \"/tmp/demandradar_fb_ads.json\"
do shell script \"echo \" & quoted form of (\"{'rawData': \" & rawJSON & \"}\") & \" > \" & tmpFile
set curlCommand to \"curl -s -X POST '\" & apiEndpoint & \"' \" & ¬
  \"-H 'Authorization: Bearer \" & apiKey & \"' \" & ¬
  \"-H 'Content-Type: application/json' \" & ¬
  \"-d @\" & tmpFile

set apiResult to do shell script curlCommand
do shell script \"rm -f \" & tmpFile

-- Step 5: Display results
display dialog \"Ads extracted and sent to DemandRadar!\" & return & return & ¬
  \"Response: \" & text 1 thru 500 of apiResult buttons {\"OK\"} default button \"OK\"

return apiResult`;
}
