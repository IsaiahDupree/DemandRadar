import { NextRequest, NextResponse } from 'next/server';
import { 
  buildAdLibraryUrl, 
  parseScrapedData, 
  convertToMetaAds,
  AdLibraryFilters,
  AD_LIBRARY_COUNTRIES,
  AD_LIBRARY_LANGUAGES
} from '@/lib/collectors/ad-library-scraper';
import { persistScrapeResult } from '@/lib/collectors/ad-library-persistence';
import { scoreAd } from '@/lib/scoring/winning-ad-scorer';
import { requireApiUser } from '@/lib/auth/access';

/**
 * Ad Library Scraper API - Full Filter Support
 * 
 * This endpoint provides the URL and extraction script for browser-based
 * scraping of Facebook Ad Library with ALL available filters.
 * 
 * Available Filters (via URL params):
 * - q: Search query (required)
 * - country: ISO country code (US, GB, CA, AU, DE, FR, etc.)
 * - status: active | inactive | all
 * - media: all | image | video | meme
 * - platforms: facebook,instagram,messenger,audience_network (comma-separated)
 * - language: ISO language code (en, es, fr, de, etc.)
 * - startDateMin: YYYY-MM-DD (ads started after this date)
 * - startDateMax: YYYY-MM-DD (ads started before this date)
 * - adType: all | political_and_issue_ads | housing | employment | credit
 * - pageId: Specific advertiser Page ID
 * 
 * Usage:
 * 1. GET /api/scrape/ad-library?q=fitness&country=US&media=video&platforms=instagram
 *    Returns: { url, extractionScript, filters }
 * 
 * 2. POST /api/scrape/ad-library
 *    Body: { rawData: { ... scraped data ... } }
 *    Returns: { ads: MetaAd[] }
 */

export async function GET(request: NextRequest) {
  const access = await requireApiUser('admin');
  if (access.response) return access.response;
  const searchParams = request.nextUrl.searchParams;
  
  // Parse all filter parameters
  const query = searchParams.get('q') || '';
  const country = searchParams.get('country') || 'US';
  const activeStatus = (searchParams.get('status') || 'active') as 'active' | 'inactive' | 'all';
  const mediaType = (searchParams.get('media') || 'all') as 'all' | 'image' | 'video' | 'meme';
  const platformsParam = searchParams.get('platforms');
  const language = searchParams.get('language');
  const startDateMin = searchParams.get('startDateMin');
  const startDateMax = searchParams.get('startDateMax');
  const adType = (searchParams.get('adType') || 'all') as 'all' | 'political_and_issue_ads' | 'housing' | 'employment' | 'credit';
  const pageId = searchParams.get('pageId');

  if (!query && !pageId) {
    return NextResponse.json({ 
      error: 'Query parameter "q" or "pageId" is required',
      availableFilters: {
        q: 'Search query (required unless pageId provided)',
        country: AD_LIBRARY_COUNTRIES.map(c => c.code),
        status: ['active', 'inactive', 'all'],
        media: ['all', 'image', 'video', 'meme'],
        platforms: ['facebook', 'instagram', 'messenger', 'audience_network'],
        language: AD_LIBRARY_LANGUAGES.map(l => l.code),
        startDateMin: 'YYYY-MM-DD',
        startDateMax: 'YYYY-MM-DD',
        adType: ['all', 'political_and_issue_ads', 'housing', 'employment', 'credit'],
        pageId: 'Specific advertiser Page ID'
      }
    }, { status: 400 });
  }

  // Parse platforms
  const platforms = platformsParam 
    ? platformsParam.split(',').filter(p => 
        ['facebook', 'instagram', 'messenger', 'audience_network'].includes(p)
      ) as ('facebook' | 'instagram' | 'messenger' | 'audience_network')[]
    : undefined;

  // Build filter object
  const filters: AdLibraryFilters = {
    query: query || '',
    country,
    activeStatus,
    mediaType,
    platforms,
    language: language || undefined,
    startDateMin: startDateMin || undefined,
    startDateMax: startDateMax || undefined,
    adType,
    pageId: pageId || undefined,
  };

  const url = buildAdLibraryUrl(filters);

  const extractionScript = `
(function() {
  var bodyText = document.body.innerText;
  var totalMatch = bodyText.match(/~?([\\d,]+)\\s+results?/i);
  var totalResults = totalMatch ? totalMatch[1] : '0';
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
  while ((match = adCopyPattern.exec(bodyText)) !== null) { var block = match[1].trim(); if (block.length > 10 && block.length < 2000) copies.push(block); }
  var activeStatuses = (bodyText.match(/\\n(Active|Inactive)\\n/g) || []).map(function(s) { return s.trim(); });
  var ctaTerms = ['Shop now','Shop Now','Learn more','Learn More','Sign up','Sign Up','Get offer','Get Offer','Book now','Book Now','Download','Contact us','Contact Us','Apply now','Apply Now','Subscribe','Order now','Order Now'];
  var ctaResults = []; var allDS = document.querySelectorAll('div, span');
  for (var d = 0; d < allDS.length; d++) { var txt = (allDS[d].innerText || '').trim(); if (txt.length > 2 && txt.length < 30 && ctaTerms.indexOf(txt) !== -1 && (ctaResults.length === 0 || ctaResults[ctaResults.length-1] !== txt)) ctaResults.push(txt); }
  var adLinks = []; var anchors = document.querySelectorAll('a[href*="l.facebook.com"], a[href*="fb.me"]');
  for (var a = 0; a < anchors.length; a++) { var href = anchors[a].href; if (href && href.indexOf('ads/library') === -1) adLinks.push(href); }
  var domainPattern = /\\n([A-Z][A-Z0-9-]+\\.[A-Z]{2,})\\n/g; var domains = [];
  while ((match = domainPattern.exec(bodyText)) !== null) { var dom = match[1].trim(); if (dom.length > 3 && dom.length < 60 && dom.indexOf(' ') === -1) domains.push(dom); }
  var headlinePattern = /[A-Z][A-Z0-9-]+\\.[A-Z]{2,}\\n(.+?)\\n(.+?)\\n(?:Shop now|Learn more|Sign up|Get offer|Book now|Download|Contact us|Apply now|Subscribe|Order now)/gi;
  var headlines = [];
  while ((match = headlinePattern.exec(bodyText)) !== null && headlines.length < 200) { headlines.push({title: match[1].trim(), description: match[2].trim()}); }
  var adImages = []; var imgs = document.querySelectorAll('img');
  for (var im = 0; im < imgs.length; im++) { var src=imgs[im].src||''; var w=imgs[im].naturalWidth||imgs[im].width||0; var h=imgs[im].naturalHeight||imgs[im].height||0; var alt=imgs[im].alt||''; if(w>=200&&h>=200&&src.indexOf('fbcdn.net')!==-1) adImages.push({src:src,alt:alt,w:w,h:h}); }
  var adVideos = []; var vids = document.querySelectorAll('video');
  for (var v = 0; v < vids.length; v++) { adVideos.push({poster:vids[v].poster||'',src:vids[v].src||'',duration:vids[v].duration||0,width:vids[v].videoWidth||0,height:vids[v].videoHeight||0}); }
  var advertiserProfiles = []; var allAnchors2 = document.querySelectorAll('a'); var seenProf = {};
  for (var ap = 0; ap < allAnchors2.length; ap++) { var href2 = allAnchors2[ap].href||''; var txt2 = (allAnchors2[ap].innerText||'').trim(); var pm = href2.match(/facebook\\.com\\/([a-zA-Z0-9._-]+)\\/?$/); if (pm && txt2.length > 1 && txt2.length < 60 && !seenProf[href2] && href2.indexOf('ads/library') === -1 && href2.indexOf('l.facebook.com') === -1 && txt2 !== 'Log in' && txt2 !== 'Privacy' && txt2 !== 'Terms' && txt2 !== 'FAQ' && txt2 !== 'Cookies' && txt2 !== 'About ads and data use') { seenProf[href2]=true; advertiserProfiles.push({name:txt2,slug:pm[1],url:href2,isNumericId:/^\\d+$/.test(pm[1])}); } }
  var multiVersionCount = 0; var allSpans2 = document.querySelectorAll('span');
  for (var mv = 0; mv < allSpans2.length; mv++) { if ((allSpans2[mv].innerText||'').trim() === 'This ad has multiple versions') multiVersionCount++; }
  var sharedCreatives = []; for (var sc2 = 0; sc2 < allSpans2.length; sc2++) { var scM = (allSpans2[sc2].innerText||'').match(/(\\d+) ads? use this creative/); if (scM) sharedCreatives.push(parseInt(scM[1])); }
  var maskDivs2 = document.querySelectorAll('div[style*="mask-image"]'); var platByY = {};
  for (var pd = 0; pd < maskDivs2.length; pd++) { var r = maskDivs2[pd].getBoundingClientRect(); if (r.width===12&&r.height===12&&r.y>200) { var yb=Math.round(r.y/10)*10; platByY[yb]=(platByY[yb]||0)+1; } }
  var platCounts = []; for (var yy in platByY) platCounts.push(platByY[yy]);
  var prices = bodyText.match(/[\\$\\u20AC\\u00A3\\u20B9]\\s*[\\d,.]+/g) || [];
  var videoDurations = bodyText.match(/\\d+:\\d+\\s*\\/\\s*\\d+:\\d+/g) || [];
  return {
    query: '${query}', country: '${country}', totalResults: totalResults,
    libraryIds: libraryIds.slice(0,200), startDates: startDates.slice(0,200), advertisers: advertisers.slice(0,200),
    sampleAdCopy: copies.slice(0,200), activeStatuses: activeStatuses.slice(0,200), ctaButtons: ctaResults.slice(0,200),
    landingLinks: adLinks.slice(0,200), landingDomains: domains.slice(0,200), headlines: headlines.slice(0,200),
    creativeImages: adImages.slice(0,200), videos: adVideos.slice(0,200),
    advertiserProfiles: advertiserProfiles.slice(0,200), multiVersionCount: multiVersionCount,
    sharedCreatives: sharedCreatives.slice(0,200), platformIconCounts: platCounts.slice(0,200),
    prices: prices.slice(0,200), videoDurations: videoDurations.slice(0,200),
    scrapedAt: new Date().toISOString(), pageUrl: window.location.href
  };
})();
`;

  return NextResponse.json({
    url,
    filters: {
      query,
      country,
      activeStatus,
      mediaType,
      platforms: platforms || 'all',
      language: language || 'all',
      dateRange: startDateMin || startDateMax ? { min: startDateMin, max: startDateMax } : 'all',
      adType,
      pageId: pageId || null,
    },
    extractionScript,
    instructions: [
      '1. Open the URL in a browser (or use Puppeteer)',
      '2. Scroll down to load more ads (increases results)',
      '3. Open browser console (F12 > Console)',
      '4. Paste and run the extraction script',
      '5. Copy the returned JSON object',
      '6. POST { rawData: <copied JSON> } to this endpoint',
    ],
    automationTip: 'For automated scraping, use Puppeteer MCP with puppeteer_navigate and puppeteer_evaluate',
  });
}

export async function POST(request: NextRequest) {
  const access = await requireApiUser('admin');
  if (access.response) return access.response;
  const startTime = Date.now();
  try {
    const body = await request.json();
    const { rawData, save, scrapedBy } = body;

    if (!rawData) {
      return NextResponse.json({ error: 'rawData is required' }, { status: 400 });
    }

    const scrapedAds = parseScrapedData(rawData);
    const metaAds = convertToMetaAds(scrapedAds);

    // Score each ad
    const scoredAds = metaAds.map(ad => {
      const score = scoreAd({
        firstSeen: ad.first_seen || undefined,
        isActive: ad.is_active,
        hasMultipleVersions: ad.raw_payload?.has_multiple_versions as boolean,
        sharedCreativeCount: ad.raw_payload?.shared_creative_count as number,
        platformCount: ad.raw_payload?.platform_icon_count as number,
        mediaType: ad.media_type,
        hasCta: !!ad.cta,
        hasLandingUrl: !!ad.landing_url,
        hasHeadline: !!ad.headline,
      });
      return { ...ad, _winScore: score.total, _runPhase: score.runPhase, _runDays: score.runDays };
    });

    // Optionally persist to Supabase
    let persistResult = null;
    if (save) {
      try {
        const scrapeResult = {
          query: rawData.query || '',
          country: rawData.country || 'US',
          totalResults: parseInt(rawData.totalResults) || 0,
          ads: scrapedAds,
          scrapedAt: rawData.scrapedAt || new Date().toISOString(),
        };
        persistResult = await persistScrapeResult(
          scrapeResult,
          scrapedBy || 'api',
          rawData.pageUrl,
          Date.now() - startTime
        );
      } catch (persistError) {
        console.error('Persist error (non-fatal):', persistError);
        persistResult = { error: persistError instanceof Error ? persistError.message : 'Persist failed' };
      }
    }

    return NextResponse.json({
      success: true,
      query: rawData.query,
      country: rawData.country,
      totalResults: parseInt(rawData.totalResults) || 0,
      adsExtracted: scoredAds.length,
      ads: scoredAds,
      scrapedAt: rawData.scrapedAt,
      ...(persistResult ? { persistence: persistResult } : {}),
    });
  } catch (error) {
    console.error('Ad Library parse error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Parse failed' },
      { status: 500 }
    );
  }
}
