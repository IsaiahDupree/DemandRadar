/**
 * Facebook Ad Library Scraper
 * 
 * Uses browser automation to scrape public ad data from Facebook Ad Library
 * when API access is not available.
 * 
 * Data extracted:
 * - Advertiser names
 * - Ad creative text
 * - Library IDs
 * - Start dates
 * - Platforms
 * - Impression counts
 * 
 * All filters available in the UI are controllable via URL parameters.
 */

import { MetaAd } from './meta';

export interface ScrapedAd {
  libraryId: string;
  advertiserName: string;
  creativeText: string;
  startDate: string;
  platforms: string[];
  impressions?: string;
  cta?: string;
  landingUrl?: string;
  landingDomain?: string;
  headline?: string;
  description?: string;
  isActive?: boolean;
  mediaType?: 'image' | 'video' | 'unknown';
  imageUrl?: string;
  videoUrl?: string;
  videoPosterUrl?: string;
  videoDuration?: number;
  videoWidth?: number;
  videoHeight?: number;
  advertiserPageId?: string;
  advertiserProfileUrl?: string;
  advertiserPageSlug?: string;
  hasMultipleVersions?: boolean;
  sharedCreativeCount?: number;
  platformIconCount?: number;
  priceText?: string;
  videoDurationText?: string;
}

export interface AdLibraryScraperResult {
  query: string;
  country: string;
  totalResults: number;
  ads: ScrapedAd[];
  scrapedAt: string;
}

/**
 * All available filter options for Ad Library
 */
export interface AdLibraryFilters {
  // Search
  query: string;
  searchType?: 'keyword_unordered' | 'keyword_exact_phrase' | 'page_id';
  
  // Location
  country?: string;  // ISO country code: US, GB, CA, AU, DE, FR, etc.
  isTargetedCountry?: boolean;
  
  // Ad Category
  adType?: 'all' | 'political_and_issue_ads' | 'housing' | 'employment' | 'credit';
  
  // Status
  activeStatus?: 'active' | 'inactive' | 'all';
  
  // Media
  mediaType?: 'all' | 'image' | 'video' | 'meme' | 'none';
  
  // Platforms (can specify multiple)
  platforms?: ('facebook' | 'instagram' | 'audience_network' | 'messenger')[];
  
  // Date Range (YYYY-MM-DD format)
  startDateMin?: string;  // Ads started running after this date
  startDateMax?: string;  // Ads started running before this date
  
  // Language (ISO language code) — can specify multiple
  language?: string;  // en, es, fr, de, pt, etc.
  contentLanguages?: string[];  // Multiple languages: ['en', 'es']
  
  // Advertiser (search by specific Page ID)
  pageId?: string;
  
  // Sorting
  sortMode?: 'relevancy_monthly_grouped' | 'total_impressions' | 'start_date';
  sortDirection?: 'asc' | 'desc';
}

/**
 * Facebook Ad Library filter bar UI controls — DOM selectors and available options.
 * Discovered from live DOM inspection (Feb 2026).
 *
 * Controls in left-to-right order:
 *   [Country ▼] [Ad category ▼] [🔍 Search input ............... ✕]
 *                                          [🔧 Filters] [⇅ Sort by ▼]
 *                                          [Active status: Active ads ✕]
 */
export const AD_LIBRARY_CONTROLS = {
  /** Country selector — combobox dropdown */
  country: {
    selector: 'div[role="combobox"]',
    matchText: (el: Element) => (el.textContent || '').includes('United States') || (el.textContent || '').includes('Search for country'),
    searchInputPlaceholder: 'Search for country',
    interaction: 'click to expand → type country name in search → click option',
    urlParam: 'country',
  },

  /** Ad category selector — combobox dropdown */
  adCategory: {
    selector: 'div[role="combobox"]',
    matchText: (el: Element) => (el.textContent || '').includes('All ads'),
    interaction: 'click to expand → click option from popup list',
    urlParam: 'ad_type',
    options: [
      { label: 'All ads', value: 'all' },
      { label: 'Issues, elections or politics', value: 'political_and_issue_ads' },
      { label: 'Housing', value: 'housing' },
      { label: 'Employment', value: 'employment' },
      { label: 'Financial products and services', value: 'credit' },
    ],
  },

  /** Main search input */
  search: {
    selector: 'input[type="search"][placeholder="Search by keyword or advertiser"]',
    fallbackSelector: 'input[placeholder*="keyword"]',
    interaction: 'click → clear → type query → press Enter',
    urlParam: 'q',
  },

  /** Clear search (X) button */
  clearSearch: {
    selector: 'div[role="button"][aria-label="Clear"]',
    interaction: 'click to clear the search input',
  },

  /** Sort by dropdown — combobox */
  sortBy: {
    selector: 'div[role="combobox"]',
    matchText: (el: Element) => (el.textContent || '').includes('Sort by'),
    interaction: 'click to expand → click option',
    urlParams: ['sort_data[mode]', 'sort_data[direction]'],
    options: [
      { label: 'Impressions: high to low', mode: 'total_impressions', direction: 'desc' },
      { label: 'Most recent', mode: 'start_date', direction: 'desc' },
    ],
  },

  /** Active status chip (removable filter tag) */
  activeStatusChip: {
    textPattern: 'Active status:',
    removeSelector: 'div[role="none"]',  // sibling with "Remove" text
    matchText: (el: Element) => (el.textContent || '').includes('Remove'),
    interaction: 'click the Remove (✕) button to clear active status filter',
    urlParam: 'active_status',
    values: ['active', 'inactive', 'all'],
  },

  /** Platform filter chip — appears when publisher_platforms[] params are set */
  platformChip: {
    textPattern: 'Platform:',
    note: 'Shows "Platform: N options selected" with Remove button',
    urlParams: ['publisher_platforms[0]', 'publisher_platforms[1]', 'publisher_platforms[2]', 'publisher_platforms[3]'],
    values: ['facebook', 'instagram', 'audience_network', 'messenger'],
  },

  /** Language filter chip — appears when content_languages[] params are set */
  languageChip: {
    textPattern: 'Language:',
    note: 'Shows "Language: English" with Remove button',
    urlParam: 'content_languages[0]',
  },

  /** Date range filter chip — appears when start_date params are set */
  dateRangeChip: {
    textPattern: 'Impressions by date:',
    note: 'Shows "Impressions by date: Between Jan 1, 2025 – May 31, 2025" with Remove button',
    urlParams: ['start_date[min]', 'start_date[max]'],
  },

  /** Clear all button — appears when multiple filters are active */
  clearAll: {
    textMatch: 'Clear all',
    interaction: 'click to remove all active filter chips at once',
  },

  // ── Filters Panel (modal dialog opened by clicking Filters button) ──

  /** Filters button — opens the filter panel dialog */
  filtersButton: {
    matchText: 'Filters',
    note: 'Text node "Filters" at y~231 in the filter bar. Walk up to a clickable parent ~90×36px.',
    interaction: 'click to open the Filters dialog panel',
  },

  /** Filters panel close (✕) button — top-right of dialog */
  filtersPanelClose: {
    matchParentRole: 'button',
    matchText: 'Close',
    note: 'span text "Close" with parentElement role="button", located at top-right (~x:999, y:221) of the dialog.',
    interaction: 'click to close the Filters dialog without applying',
  },

  /** Filters panel → Language dropdown */
  filtersPanelLanguage: {
    selector: 'div[role="combobox"]',
    matchText: (el: Element) => {
      const t = (el.textContent || '').trim();
      const r = el.getBoundingClientRect();
      return r.x > 400 && (t.includes('languages') || t === 'English' || t === 'German' || t === 'Italian' || t === 'Spanish');
    },
    interaction: 'click to expand → click option from role="option" list',
    options: [
      { label: 'All languages' },
      { label: 'English' },
      { label: 'German' },
      { label: 'Italian' },
      { label: 'Spanish' },
    ],
  },

  /** Filters panel → Advertiser dropdown (with search input) */
  filtersPanelAdvertiser: {
    selector: 'div[role="combobox"]',
    matchText: (el: Element) => {
      const t = (el.textContent || '').trim();
      const r = el.getBoundingClientRect();
      return r.x > 400 && (t.includes('advertisers') || t.includes('advertiser'));
    },
    interaction: 'click to expand → type in the search input → click matching option',
    note: 'Opens a searchable list of advertisers matching the current search query.',
  },

  /** Filters panel → Platform dropdown */
  filtersPanelPlatform: {
    selector: 'div[role="combobox"]',
    matchText: (el: Element) => {
      const t = (el.textContent || '').trim();
      const r = el.getBoundingClientRect();
      return r.x > 400 && t.includes('platform');
    },
    interaction: 'click to expand → click option from role="option" list',
    options: [
      { label: 'All platforms' },
      { label: 'Facebook' },
      { label: 'Instagram' },
      { label: 'Audience Network' },
      { label: 'Messenger' },
      { label: 'WhatsApp' },
      { label: 'Threads' },
    ],
  },

  /** Filters panel → Media type dropdown */
  filtersPanelMediaType: {
    selector: 'div[role="combobox"]',
    matchText: (el: Element) => {
      const t = (el.textContent || '').trim();
      const r = el.getBoundingClientRect();
      return r.x > 400 && t.includes('media');
    },
    interaction: 'click to expand → click option from role="option" list',
    options: [
      { label: 'All media types' },
      { label: 'Images' },
      { label: 'Memes' },
      { label: 'Images and memes' },
      { label: 'Videos' },
      { label: 'No image or video' },
    ],
  },

  /** Filters panel → Active status dropdown */
  filtersPanelActiveStatus: {
    selector: 'div[role="combobox"]',
    matchText: (el: Element) => {
      const t = (el.textContent || '').trim();
      const r = el.getBoundingClientRect();
      return r.x > 400 && (t.includes('Active ads') || t.includes('Inactive ads') || t.includes('Active and inactive'));
    },
    interaction: 'click to expand → click option from role="option" list',
    options: [
      { label: 'Active and inactive' },
      { label: 'Active ads' },
      { label: 'Inactive ads' },
    ],
  },

  /** Filters panel → Impressions by date — From input */
  filtersPanelDateFrom: {
    selector: 'input[placeholder="mm/dd/yyyy"]',
    matchIndex: 0,
    note: 'First mm/dd/yyyy input (x~491). Default value is ~7 years ago.',
    interaction: 'click → clear → type date string (e.g. "01/01/2025")',
  },

  /** Filters panel → Impressions by date — To input */
  filtersPanelDateTo: {
    selector: 'input[placeholder="mm/dd/yyyy"]',
    matchIndex: 1,
    note: 'Second mm/dd/yyyy input (x~768). Default value is today.',
    interaction: 'click → clear → type date string (e.g. "12/31/2025")',
  },

  /** Filters panel → Apply button */
  filtersPanelApply: {
    selector: 'div[role="none"]',
    matchText: (el: Element) => {
      const t = ((el as HTMLElement).innerText || '').trim();
      return t.includes('Apply') && t.includes('filter');
    },
    note: 'Text changes to "Apply N filter(s)" based on how many filters are set.',
    interaction: 'click to apply all selected filters and close the panel',
  },

  /** Filters panel → Clear all button */
  filtersPanelClearAll: {
    selector: 'div[role="none"]',
    matchText: (el: Element) => {
      const t = ((el as HTMLElement).innerText || '').trim();
      const r = el.getBoundingClientRect();
      return t === 'Clear all' && r.y > 700;
    },
    interaction: 'click to reset all filter panel fields to defaults',
  },
} as const;

/**
 * Available countries for Ad Library
 */
export const AD_LIBRARY_COUNTRIES = [
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'CA', name: 'Canada' },
  { code: 'AU', name: 'Australia' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'ES', name: 'Spain' },
  { code: 'IT', name: 'Italy' },
  { code: 'BR', name: 'Brazil' },
  { code: 'MX', name: 'Mexico' },
  { code: 'IN', name: 'India' },
  { code: 'JP', name: 'Japan' },
  // Add more as needed
];

/**
 * Available languages for filtering
 */
export const AD_LIBRARY_LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'it', name: 'Italian' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'zh', name: 'Chinese' },
  // Add more as needed
];

/**
 * Build Ad Library search URL with full filter support
 */
export function buildAdLibraryUrl(
  queryOrFilters: string | AdLibraryFilters,
  country: string = 'US',
  options: {
    activeStatus?: 'active' | 'inactive' | 'all';
    adType?: 'all' | 'political_and_issue_ads' | 'housing' | 'employment' | 'credit';
    mediaType?: 'all' | 'image' | 'video' | 'meme';
  } = {}
): string {
  // Handle simple string query for backward compatibility
  if (typeof queryOrFilters === 'string') {
    const { activeStatus = 'active', adType = 'all', mediaType = 'all' } = options;
    
    const params = new URLSearchParams({
      active_status: activeStatus,
      ad_type: adType,
      country: country,
      is_targeted_country: 'false',
      media_type: mediaType,
      q: queryOrFilters,
      search_type: 'keyword_unordered',
    });

    return `https://www.facebook.com/ads/library/?${params}`;
  }
  
  // Handle full filter object
  const filters = queryOrFilters;
  const params = new URLSearchParams();
  
  // Required parameters
  params.set('q', filters.query);
  params.set('search_type', filters.searchType || 'keyword_unordered');
  params.set('country', filters.country || 'US');
  params.set('ad_type', filters.adType || 'all');
  params.set('active_status', filters.activeStatus || 'active');
  params.set('is_targeted_country', String(filters.isTargetedCountry ?? false));
  
  // Media type
  if (filters.mediaType && filters.mediaType !== 'all') {
    params.set('media_type', filters.mediaType);
  } else {
    params.set('media_type', 'all');
  }
  
  // Platforms (array format)
  if (filters.platforms && filters.platforms.length > 0) {
    filters.platforms.forEach((platform, index) => {
      params.set(`publisher_platforms[${index}]`, platform);
    });
  }
  
  // Date range
  if (filters.startDateMin) {
    params.set('start_date[min]', filters.startDateMin);
  }
  if (filters.startDateMax) {
    params.set('start_date[max]', filters.startDateMax);
  }
  
  // Language
  if (filters.language) {
    params.set('content_languages[0]', filters.language);
  }
  
  // Page ID (for searching specific advertiser)
  if (filters.pageId) {
    params.set('view_all_page_id', filters.pageId);
  }
  
  // Multiple content languages
  if (filters.contentLanguages && filters.contentLanguages.length > 0) {
    filters.contentLanguages.forEach((lang, index) => {
      params.set(`content_languages[${index}]`, lang);
    });
  }
  
  // Sort
  if (filters.sortMode) {
    params.set('sort_data[mode]', filters.sortMode);
    params.set('sort_data[direction]', filters.sortDirection || 'desc');
  }
  
  return `https://www.facebook.com/ads/library/?${params}`;
}

/**
 * Build URL for searching a specific advertiser's ads
 */
export function buildAdvertiserUrl(pageId: string, country: string = 'US'): string {
  return buildAdLibraryUrl({
    query: '',
    pageId: pageId,
    country: country,
    activeStatus: 'all',
  });
}

/**
 * Parse scraped text data into structured ads
 */
export function parseScrapedData(rawData: {
  totalResults: string;
  libraryIds: string[];
  startDates: string[];
  advertisers: string[];
  sampleAdCopy: string[];
  activeStatuses?: string[];
  ctaButtons?: string[];
  landingLinks?: string[];
  landingDomains?: string[];
  headlines?: { title: string; description: string }[];
  creativeImages?: { src: string; alt: string; w: number; h: number }[];
  videos?: { poster: string; src: string; duration: number; width: number; height: number }[];
  advertiserProfiles?: { name: string; slug: string; url: string; isNumericId: boolean }[];
  multiVersionCount?: number;
  sharedCreatives?: number[];
  platformIconCounts?: number[];
  prices?: string[];
  videoDurations?: string[];
}): ScrapedAd[] {
  const ads: ScrapedAd[] = [];
  
  // Clean advertiser names
  const cleanAdvertisers = rawData.advertisers
    .map(a => a.replace(/^See (ad|summary) details\n/, '').trim())
    .filter(a => a.length > 1 && a.length < 80 && !a.includes('\n'));

  // Match library IDs with advertisers
  const libraryIds = rawData.libraryIds.map(id => id.replace('Library ID: ', ''));
  
  // Extract ad copy from samples
  const adCopies = rawData.sampleAdCopy
    .filter(text => 
      !text.includes('United States') && 
      !text.includes('All ads') &&
      !text.includes('System status') &&
      !text.includes('results') &&
      text.length > 10
    );

  const activeStatuses = rawData.activeStatuses || [];
  const ctaButtons = rawData.ctaButtons || [];
  const landingLinks = rawData.landingLinks || [];
  const landingDomains = rawData.landingDomains || [];
  const headlines = rawData.headlines || [];
  const creativeImages = rawData.creativeImages || [];
  const videos = rawData.videos || [];
  const advertiserProfiles = rawData.advertiserProfiles || [];
  const sharedCreatives = rawData.sharedCreatives || [];
  const platformIconCounts = rawData.platformIconCounts || [];
  const prices = rawData.prices || [];
  const videoDurations = rawData.videoDurations || [];

  // Build a lookup from advertiser name → profile info
  const profileByName: Record<string, { slug: string; url: string; isNumericId: boolean }> = {};
  for (const p of advertiserProfiles) {
    profileByName[p.name] = { slug: p.slug, url: p.url, isNumericId: p.isNumericId };
  }

  // Build ad objects
  for (let i = 0; i < Math.min(libraryIds.length, cleanAdvertisers.length); i++) {
    const hasVideo = i < videos.length;
    const hasImage = i < creativeImages.length;
    const profile = profileByName[cleanAdvertisers[i]];
    
    ads.push({
      libraryId: libraryIds[i],
      advertiserName: cleanAdvertisers[i] || `Advertiser ${i + 1}`,
      creativeText: adCopies[i] || '',
      startDate: rawData.startDates[i]?.replace('Started running on ', '') || '',
      platforms: ['facebook'],
      isActive: activeStatuses[i] ? activeStatuses[i] === 'Active' : undefined,
      cta: ctaButtons[i] || undefined,
      landingUrl: landingLinks[i] || undefined,
      landingDomain: landingDomains[i] || undefined,
      headline: headlines[i]?.title || undefined,
      description: headlines[i]?.description || undefined,
      mediaType: hasVideo ? 'video' : hasImage ? 'image' : 'unknown',
      imageUrl: hasImage ? creativeImages[i].src : undefined,
      videoUrl: hasVideo ? videos[i].src : undefined,
      videoPosterUrl: hasVideo ? videos[i].poster : undefined,
      videoDuration: hasVideo ? videos[i].duration : undefined,
      videoWidth: hasVideo ? videos[i].width : undefined,
      videoHeight: hasVideo ? videos[i].height : undefined,
      advertiserProfileUrl: profile?.url || undefined,
      advertiserPageSlug: profile?.slug || undefined,
      advertiserPageId: profile?.isNumericId ? profile.slug : undefined,
      hasMultipleVersions: (rawData.multiVersionCount || 0) > 0 ? undefined : undefined,
      sharedCreativeCount: sharedCreatives[i] || undefined,
      platformIconCount: platformIconCounts[i] || undefined,
      priceText: prices[i] || undefined,
      videoDurationText: videoDurations[i] || undefined,
    });
  }

  return ads;
}

/**
 * Convert scraped ads to MetaAd format for pipeline compatibility
 */
export function convertToMetaAds(scrapedAds: ScrapedAd[]): MetaAd[] {
  return scrapedAds.map(ad => ({
    source: 'meta' as const,
    advertiser_name: ad.advertiserName,
    creative_text: ad.creativeText,
    headline: ad.headline,
    description: ad.description,
    cta: ad.cta,
    landing_url: ad.landingUrl,
    first_seen: ad.startDate,
    last_seen: undefined,
    is_active: ad.isActive ?? true,
    media_type: (ad.mediaType || 'unknown') as 'image' | 'video' | 'carousel' | 'unknown',
    raw_payload: {
      library_id: ad.libraryId,
      platforms: ad.platforms,
      impressions: ad.impressions,
      scraped: true,
      scraped_by: 'browser',
      landing_domain: ad.landingDomain,
      image_url: ad.imageUrl,
      video_url: ad.videoUrl,
      video_poster_url: ad.videoPosterUrl,
      video_duration: ad.videoDuration,
      video_width: ad.videoWidth,
      video_height: ad.videoHeight,
      advertiser_page_id: ad.advertiserPageId,
      advertiser_profile_url: ad.advertiserProfileUrl,
      advertiser_page_slug: ad.advertiserPageSlug,
      has_multiple_versions: ad.hasMultipleVersions,
      shared_creative_count: ad.sharedCreativeCount,
      platform_icon_count: ad.platformIconCount,
      price_text: ad.priceText,
      video_duration_text: ad.videoDurationText,
    },
  }));
}

/**
 * Browser automation script to extract ad data
 * Run this in browser console or via Puppeteer
 */
/**
 * Comprehensive browser extraction script — tested against live FB Ad Library HTML.
 * Extracts: library IDs, advertisers, ad copy, CTAs, landing URLs/domains,
 * headlines/descriptions, active statuses, creative images, videos, and more.
 * Run in browser console or via Playwright/AppleScript.
 */
export const EXTRACTION_SCRIPT = `
(function() {
  var bodyText = document.body.innerText;

  // Total results
  var totalMatch = bodyText.match(/~?([\\d,]+)\\s+results?/i);
  var totalResults = totalMatch ? totalMatch[1] : '0';

  // Library IDs
  var libraryIds = (bodyText.match(/Library ID:\\s*\\d+/g) || []).map(function(m) { return m.replace('Library ID:', '').trim(); });

  // Start dates
  var startDates = (bodyText.match(/Started running on\\s+[A-Za-z]+ \\d+, \\d+/g) || []).map(function(m) { return m.replace('Started running on', '').trim(); });

  // Advertiser names (line before "Sponsored")
  var lines = bodyText.split('\\n');
  var advertisers = [];
  for (var i = 0; i < lines.length; i++) {
    if (lines[i].trim() === 'Sponsored' && i > 0) {
      var name = lines[i - 1].trim();
      if (name.length > 1 && name.length < 80 && name.indexOf('See ad') === -1 && name.indexOf('results') === -1) {
        advertisers.push(name);
      }
    }
  }
  advertisers = advertisers.filter(function(v, i, a) { return a.indexOf(v) === i; });

  // Ad copy blocks
  var adCopyPattern = /Sponsored\\n([\\s\\S]*?)(?=Library ID:|Started running|$)/g;
  var copies = []; var match;
  while ((match = adCopyPattern.exec(bodyText)) !== null) {
    var block = match[1].trim();
    if (block.length > 10 && block.length < 2000) copies.push(block);
  }

  // Active/Inactive status per ad
  var activeStatuses = (bodyText.match(/\\n(Active|Inactive)\\n/g) || []).map(function(s) { return s.trim(); });

  // CTA buttons (FB renders as div/span, not button/a)
  var ctaTerms = ['Shop now','Shop Now','Learn more','Learn More','Sign up','Sign Up','Get offer','Get Offer','Book now','Book Now','Download','Contact us','Contact Us','Apply now','Apply Now','Subscribe','Watch more','Watch More','Order now','Order Now','Try now','Try Now','Start Free Trial','Get started','Get Started','See more','See More'];
  var ctaResults = []; var allDS = document.querySelectorAll('div, span');
  for (var d = 0; d < allDS.length; d++) {
    var txt = (allDS[d].innerText || '').trim();
    if (txt.length > 2 && txt.length < 30 && ctaTerms.indexOf(txt) !== -1 && (ctaResults.length === 0 || ctaResults[ctaResults.length - 1] !== txt)) ctaResults.push(txt);
  }

  // Landing page links
  var adLinks = []; var anchors = document.querySelectorAll('a[href*="l.facebook.com"], a[href*="fb.me"]');
  for (var a = 0; a < anchors.length; a++) { var href = anchors[a].href; if (href && href.indexOf('ads/library') === -1) adLinks.push(href); }

  // Landing page domains (uppercase domain text)
  var domainPattern = /\\n([A-Z][A-Z0-9-]+\\.[A-Z]{2,})\\n/g;
  var domains = [];
  while ((match = domainPattern.exec(bodyText)) !== null) {
    var dom = match[1].trim();
    if (dom.length > 3 && dom.length < 60 && dom.indexOf(' ') === -1) domains.push(dom);
  }

  // Link preview headlines: DOMAIN -> title -> description -> CTA
  var headlinePattern = /[A-Z][A-Z0-9-]+\\.[A-Z]{2,}\\n(.+?)\\n(.+?)\\n(?:Shop now|Learn more|Sign up|Get offer|Book now|Download|Contact us|Apply now|Subscribe|Order now)/gi;
  var headlines = [];
  while ((match = headlinePattern.exec(bodyText)) !== null && headlines.length < 100) {
    headlines.push({ title: match[1].trim(), description: match[2].trim() });
  }

  // Creative images (600x600+ from fbcdn.net)
  var adImages = []; var imgs = document.querySelectorAll('img');
  for (var im = 0; im < imgs.length; im++) {
    var src = imgs[im].src || '';
    var w = imgs[im].naturalWidth || imgs[im].width || 0;
    var h = imgs[im].naturalHeight || imgs[im].height || 0;
    var alt = imgs[im].alt || '';
    if (w >= 200 && h >= 200 && src.indexOf('fbcdn.net') !== -1) {
      adImages.push({ src: src, alt: alt, w: w, h: h });
    }
  }

  // Videos with poster, src, duration, dimensions
  var adVideos = []; var vids = document.querySelectorAll('video');
  for (var v = 0; v < vids.length; v++) {
    adVideos.push({
      poster: vids[v].poster || '',
      src: vids[v].src || '',
      duration: vids[v].duration || 0,
      width: vids[v].videoWidth || 0,
      height: vids[v].videoHeight || 0
    });
  }

  // Advertiser profile URLs (facebook.com/pagename/)
  var advertiserProfiles = []; var allAnchors = document.querySelectorAll('a');
  var seenProfiles = {};
  for (var ap = 0; ap < allAnchors.length; ap++) {
    var href = allAnchors[ap].href || '';
    var txt = (allAnchors[ap].innerText || '').trim();
    var pageMatch = href.match(/facebook\\.com\\/([a-zA-Z0-9._-]+)\\/?$/);
    if (pageMatch && txt.length > 1 && txt.length < 60 && !seenProfiles[href] &&
        href.indexOf('ads/library') === -1 && href.indexOf('l.facebook.com') === -1 &&
        txt !== 'Log in' && txt !== 'Privacy' && txt !== 'Terms' && txt !== 'FAQ' &&
        txt !== 'Cookies' && txt !== 'About ads and data use') {
      seenProfiles[href] = true;
      advertiserProfiles.push({ name: txt, slug: pageMatch[1], url: href, isNumericId: /^\\d+$/.test(pageMatch[1]) });
    }
  }

  // Multi-version ad indicators
  var multiVersionCount = 0;
  var allSpans = document.querySelectorAll('span');
  for (var mv = 0; mv < allSpans.length; mv++) {
    if ((allSpans[mv].innerText || '').trim() === 'This ad has multiple versions') multiVersionCount++;
  }

  // Shared creative counts ("N ads use this creative and text")
  var sharedCreatives = [];
  for (var sc = 0; sc < allSpans.length; sc++) {
    var scMatch = (allSpans[sc].innerText || '').match(/(\\d+) ads? use this creative/);
    if (scMatch) sharedCreatives.push(parseInt(scMatch[1]));
  }

  // Platform icon count per ad (12px CSS mask-image divs grouped by Y position)
  var maskDivs = document.querySelectorAll('div[style*="mask-image"]');
  var platformsByY = {};
  for (var pd = 0; pd < maskDivs.length; pd++) {
    var rect = maskDivs[pd].getBoundingClientRect();
    if (rect.width === 12 && rect.height === 12 && rect.y > 200) {
      var yBucket = Math.round(rect.y / 10) * 10;
      platformsByY[yBucket] = (platformsByY[yBucket] || 0) + 1;
    }
  }
  var platformCounts = [];
  for (var y in platformsByY) platformCounts.push(platformsByY[y]);

  // Price text ($, €, £, ₹ followed by numbers)
  var prices = bodyText.match(/[\\$€£₹]\\s*[\\d,.]+/g) || [];

  // Video duration timestamps (0:00 / 0:28 format)
  var videoDurations = bodyText.match(/\\d+:\\d+\\s*\\/\\s*\\d+:\\d+/g) || [];

  // Active filter chips
  var filterChips = [];
  var chipPatterns = [/Active status:\\s*[^\\n]+/, /Platform:\\s*[^\\n]+/, /Language:\\s*[^\\n]+/, /Impressions by date:\\s*[^\\n]+/];
  for (var cp = 0; cp < chipPatterns.length; cp++) {
    var chipMatch = bodyText.match(chipPatterns[cp]);
    if (chipMatch) filterChips.push(chipMatch[0].replace(/\\s*Remove.*/, '').trim());
  }

  return {
    totalResults: totalResults,
    libraryIds: libraryIds.slice(0, 200),
    startDates: startDates.slice(0, 200),
    advertisers: advertisers.slice(0, 200),
    sampleAdCopy: copies.slice(0, 200),
    activeStatuses: activeStatuses.slice(0, 200),
    ctaButtons: ctaResults.slice(0, 200),
    landingLinks: adLinks.slice(0, 200),
    landingDomains: domains.slice(0, 200),
    headlines: headlines.slice(0, 200),
    creativeImages: adImages.slice(0, 200),
    videos: adVideos.slice(0, 200),
    advertiserProfiles: advertiserProfiles.slice(0, 200),
    multiVersionCount: multiVersionCount,
    sharedCreatives: sharedCreatives.slice(0, 200),
    platformIconCounts: platformCounts.slice(0, 200),
    prices: prices.slice(0, 200),
    videoDurations: videoDurations.slice(0, 200),
    filterChips: filterChips,
    scrapedAt: new Date().toISOString(),
    pageUrl: window.location.href,
    pageTitle: document.title
  };
})();
`;
