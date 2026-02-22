/**
 * Playwright Facebook Ad Library Scraper
 *
 * Programmatically controls a real browser (Chromium, Firefox, or WebKit/Safari)
 * to navigate Facebook Ad Library, apply all available filters, scroll to load
 * ads, and extract structured ad data — no manual steps required.
 *
 * Usage:
 *   const scraper = new PlaywrightAdLibraryScraper();
 *   const result = await scraper.scrape({ query: 'fitness', country: 'US' });
 *   await scraper.close();
 */

import { Browser, BrowserContext, Page, chromium, firefox, webkit } from 'playwright';
import { AdLibraryFilters, buildAdLibraryUrl } from './ad-library-scraper';
import { MetaAd } from './meta';

export type BrowserEngine = 'chromium' | 'firefox' | 'webkit';

export interface ScraperOptions {
  /** Browser engine to use. 'webkit' = Safari engine. Default: 'chromium' */
  browser?: BrowserEngine;
  /** Number of scroll passes to load more ads. Default: 3 */
  scrollPasses?: number;
  /** Milliseconds to wait after each scroll. Default: 2000 */
  scrollDelay?: number;
  /** Milliseconds to wait for initial page load. Default: 4000 */
  pageLoadDelay?: number;
  /** Run headless (no visible browser window). Default: true */
  headless?: boolean;
  /** Max ads to extract. Default: 100 */
  maxAds?: number;
  /** User agent string override */
  userAgent?: string;
}

export interface ScrapedAdRaw {
  libraryId: string;
  advertiserName: string;
  creativeText: string;
  headline?: string;
  description?: string;
  cta?: string;
  landingUrl?: string;
  startDate: string;
  endDate?: string;
  platforms: string[];
  impressions?: string;
  isActive: boolean;
}

export interface PlaywrightScrapeResult {
  query: string;
  country: string;
  filters: AdLibraryFilters;
  totalResultsText: string;
  totalResultsCount: number;
  ads: MetaAd[];
  rawAds: ScrapedAdRaw[];
  scrapedAt: string;
  durationMs: number;
  pageUrl: string;
  scrollPassesCompleted: number;
  browser: BrowserEngine;
}

export class PlaywrightAdLibraryScraper {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private options: Required<ScraperOptions>;

  constructor(options: ScraperOptions = {}) {
    this.options = {
      browser: options.browser ?? 'chromium',
      scrollPasses: options.scrollPasses ?? 3,
      scrollDelay: options.scrollDelay ?? 2000,
      pageLoadDelay: options.pageLoadDelay ?? 4000,
      headless: options.headless ?? true,
      maxAds: options.maxAds ?? 100,
      userAgent: options.userAgent ?? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    };
  }

  /**
   * Launch the browser. Called automatically by scrape() if not already launched.
   */
  async launch(): Promise<void> {
    const launcher = this.options.browser === 'firefox'
      ? firefox
      : this.options.browser === 'webkit'
        ? webkit
        : chromium;

    this.browser = await launcher.launch({
      headless: this.options.headless,
      args: this.options.browser === 'chromium' ? [
        '--no-sandbox',
        '--disable-blink-features=AutomationControlled',
        '--disable-dev-shm-usage',
      ] : [],
    });

    this.context = await this.browser.newContext({
      userAgent: this.options.userAgent,
      viewport: { width: 1280, height: 900 },
      locale: 'en-US',
      timezoneId: 'America/New_York',
      // Block images/fonts to speed up scraping
      extraHTTPHeaders: {
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    // Block unnecessary resources to speed up scraping
    await this.context.route('**/*.{png,jpg,jpeg,gif,webp,svg,woff,woff2,ttf,otf}', route => route.abort());
    await this.context.route('**/video/**', route => route.abort());
  }

  /**
   * Close the browser and release resources.
   */
  async close(): Promise<void> {
    if (this.context) {
      await this.context.close();
      this.context = null;
    }
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  /**
   * Main scrape method. Navigates to Facebook Ad Library with the given filters,
   * scrolls to load ads, and returns structured ad data.
   */
  async scrape(filters: AdLibraryFilters): Promise<PlaywrightScrapeResult> {
    const startTime = Date.now();

    if (!this.browser || !this.context) {
      await this.launch();
    }

    const url = buildAdLibraryUrl(filters);
    const page = await this.context!.newPage();

    try {
      return await this._scrapeWithPage(page, filters, url, startTime);
    } finally {
      await page.close();
    }
  }

  /**
   * Scrape multiple queries in sequence, reusing the same browser.
   */
  async scrapeMultiple(filtersList: AdLibraryFilters[]): Promise<PlaywrightScrapeResult[]> {
    if (!this.browser || !this.context) {
      await this.launch();
    }

    const results: PlaywrightScrapeResult[] = [];
    for (const filters of filtersList) {
      const result = await this.scrape(filters);
      results.push(result);
    }
    return results;
  }

  private async _scrapeWithPage(
    page: Page,
    filters: AdLibraryFilters,
    url: string,
    startTime: number
  ): Promise<PlaywrightScrapeResult> {
    // Navigate to Ad Library
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Wait for initial content to render
    await page.waitForTimeout(this.options.pageLoadDelay);

    // Dismiss cookie/login dialogs if present
    await this._dismissDialogs(page);

    // Scroll to load more ads
    let scrollsCompleted = 0;
    for (let i = 0; i < this.options.scrollPasses; i++) {
      const prevHeight = await page.evaluate(() => document.body.scrollHeight);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(this.options.scrollDelay);

      // Check if new content loaded
      const newHeight = await page.evaluate(() => document.body.scrollHeight);
      scrollsCompleted++;
      if (newHeight === prevHeight) break; // No more content
    }

    // Extract all ad data
    const extracted = await this._extractAds(page, filters.query, filters.country ?? 'US');

    const durationMs = Date.now() - startTime;

    return {
      query: filters.query,
      country: filters.country ?? 'US',
      filters,
      totalResultsText: extracted.totalResultsText,
      totalResultsCount: extracted.totalResultsCount,
      ads: extracted.metaAds,
      rawAds: extracted.rawAds,
      scrapedAt: new Date().toISOString(),
      durationMs,
      pageUrl: page.url(),
      scrollPassesCompleted: scrollsCompleted,
      browser: this.options.browser,
    };
  }

  private async _dismissDialogs(page: Page): Promise<void> {
    // Try to close cookie consent / login prompts
    const dismissSelectors = [
      '[aria-label="Close"]',
      '[data-testid="cookie-policy-manage-dialog-accept-button"]',
      'button[title="Close"]',
      '[aria-label="Decline optional cookies"]',
    ];

    for (const selector of dismissSelectors) {
      try {
        const el = page.locator(selector).first();
        if (await el.isVisible({ timeout: 1000 })) {
          await el.click({ timeout: 1000 });
          await page.waitForTimeout(500);
        }
      } catch {
        // Ignore — dialog may not be present
      }
    }
  }

  private async _extractAds(
    page: Page,
    query: string,
    country: string
  ): Promise<{
    totalResultsText: string;
    totalResultsCount: number;
    rawAds: ScrapedAdRaw[];
    metaAds: MetaAd[];
  }> {
    const data = await page.evaluate((maxAds: number) => {
      // ── Total results count ──────────────────────────────────
      const bodyText = document.body.innerText;
      const totalMatch = bodyText.match(/~?([\d,]+)\s+results?/i);
      const totalResultsText = totalMatch ? totalMatch[0] : '0 results';
      const totalResultsCount = totalMatch
        ? parseInt(totalMatch[1].replace(/,/g, ''), 10)
        : 0;

      // ── Library IDs ──────────────────────────────────────────
      const libraryIdMatches = bodyText.match(/Library ID:\s*(\d+)/g) || [];
      const libraryIds = libraryIdMatches.map(m => m.replace('Library ID:', '').trim());

      // ── Start/end dates ──────────────────────────────────────
      const startDateMatches = bodyText.match(/Started running on\s+[A-Za-z]+ \d+, \d+/g) || [];
      const startDates = startDateMatches.map(m => m.replace('Started running on', '').trim());

      // ── Advertiser names (appear just before "Sponsored") ────
      const lines = bodyText.split('\n');
      const advertisers: string[] = [];
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].trim() === 'Sponsored' && i > 0) {
          const name = lines[i - 1].trim();
          if (name.length > 1 && name.length < 80 && !name.includes('See ad') && !name.includes('results')) {
            advertisers.push(name);
          }
        }
      }

      // ── Ad creative text ─────────────────────────────────────
      // Look for text blocks between "Sponsored" and "Library ID"
      const adCopyBlocks: string[] = [];
      const adCopyPattern = /Sponsored\n([\s\S]*?)(?=Library ID:|Started running|$)/g;
      let match;
      while ((match = adCopyPattern.exec(bodyText)) !== null) {
        const block = match[1].trim();
        if (block.length > 10 && block.length < 2000) {
          adCopyBlocks.push(block);
        }
      }

      // ── CTA buttons (FB renders these as div/span, not a/button) ──
      const ctaTerms = new Set(['Shop now','Shop Now','Learn more','Learn More','Sign up','Sign Up','Get offer','Get Offer','Book now','Book Now','Download','Contact us','Contact Us','Apply now','Apply Now','Subscribe','Watch more','Watch More','Get Quote','See Menu','Order now','Order Now','Try now','Try Now','Start Free Trial','Get started','Get Started','See more','See More']);
      const ctaElements: string[] = [];
      const allDivSpan = document.querySelectorAll('div, span');
      for (let d = 0; d < allDivSpan.length; d++) {
        const txt = (allDivSpan[d] as HTMLElement).innerText?.trim() || '';
        if (txt.length > 2 && txt.length < 30 && ctaTerms.has(txt)) {
          ctaElements.push(txt);
        }
      }
      // Dedupe consecutive duplicates (FB renders each CTA in both div and span)
      const ctaDedupe: string[] = [];
      for (let d = 0; d < ctaElements.length; d++) {
        if (d === 0 || ctaElements[d] !== ctaElements[d - 1]) ctaDedupe.push(ctaElements[d]);
      }

      // ── Landing URLs ─────────────────────────────────────────
      const adLinks = Array.from(document.querySelectorAll('a[href*="l.facebook.com"], a[href*="fb.me"]'))
        .map(el => (el as HTMLAnchorElement).href)
        .filter(href => href && !href.includes('ads/library'));

      // ── Landing page domains (uppercase domain text) ───────
      const domainPattern = /\n([A-Z][A-Z0-9-]+\.[A-Z]{2,})\n/g;
      const landingDomains: string[] = [];
      let domMatch;
      while ((domMatch = domainPattern.exec(bodyText)) !== null) {
        const dom = domMatch[1].trim();
        if (dom.length > 3 && dom.length < 60 && !dom.includes(' ')) landingDomains.push(dom);
      }

      // ── Link preview headlines: DOMAIN → title → description → CTA ──
      const headlinePattern = /[A-Z][A-Z0-9-]+\.[A-Z]{2,}\n(.+?)\n(.+?)\n(?:Shop now|Learn more|Sign up|Get offer|Book now|Download|Contact us|Apply now|Subscribe|Order now)/gi;
      const headlines: { title: string; description: string }[] = [];
      let hlMatch;
      while ((hlMatch = headlinePattern.exec(bodyText)) !== null && headlines.length < 200) {
        headlines.push({ title: hlMatch[1].trim(), description: hlMatch[2].trim() });
      }

      // ── Creative images (200x200+ from fbcdn.net) ──────────
      const adImages: { src: string; alt: string; w: number; h: number }[] = [];
      const imgs = document.querySelectorAll('img');
      for (let im = 0; im < imgs.length; im++) {
        const src = (imgs[im] as HTMLImageElement).src || '';
        const w = (imgs[im] as HTMLImageElement).naturalWidth || (imgs[im] as HTMLImageElement).width || 0;
        const h = (imgs[im] as HTMLImageElement).naturalHeight || (imgs[im] as HTMLImageElement).height || 0;
        const alt = (imgs[im] as HTMLImageElement).alt || '';
        if (w >= 200 && h >= 200 && src.includes('fbcdn.net')) {
          adImages.push({ src, alt, w, h });
        }
      }

      // ── Videos with poster, src, duration, dimensions ──────
      const adVideos: { poster: string; src: string; duration: number; width: number; height: number }[] = [];
      const vids = document.querySelectorAll('video');
      for (let v = 0; v < vids.length; v++) {
        const vid = vids[v] as HTMLVideoElement;
        adVideos.push({
          poster: vid.poster || '',
          src: vid.src || '',
          duration: vid.duration || 0,
          width: vid.videoWidth || 0,
          height: vid.videoHeight || 0,
        });
      }

      // ── Platform indicators ──────────────────────────────────
      const platformText = bodyText.toLowerCase();
      const platforms: string[] = [];
      if (platformText.includes('facebook')) platforms.push('facebook');
      if (platformText.includes('instagram')) platforms.push('instagram');
      if (platformText.includes('messenger')) platforms.push('messenger');
      if (platformText.includes('audience network')) platforms.push('audience_network');

      // ── Active/Inactive status per ad ──────────────────────────
      const activeStatuses = (bodyText.match(/\n(Active|Inactive)\n/g) || []).map(s => s.trim());

      // ── Build raw ad objects ─────────────────────────────────
      const count = Math.min(
        Math.max(libraryIds.length, advertisers.length),
        maxAds
      );

      const rawAds = [];
      for (let i = 0; i < count; i++) {
        const hasVideo = i < adVideos.length;
        const hasImage = i < adImages.length;
        rawAds.push({
          libraryId: libraryIds[i] || `unknown-${i}`,
          advertiserName: advertisers[i] || `Advertiser ${i + 1}`,
          creativeText: adCopyBlocks[i] || '',
          startDate: startDates[i] || '',
          endDate: undefined,
          platforms: platforms.length > 0 ? platforms : ['facebook'],
          impressions: undefined,
          isActive: activeStatuses[i] ? activeStatuses[i] === 'Active' : true,
          cta: ctaDedupe[i] || undefined,
          landingUrl: adLinks[i] || undefined,
          landingDomain: landingDomains[i] || undefined,
          headline: headlines[i]?.title || undefined,
          description: headlines[i]?.description || undefined,
          mediaType: hasVideo ? 'video' : hasImage ? 'image' : 'unknown',
          imageUrl: hasImage ? adImages[i].src : undefined,
          videoUrl: hasVideo ? adVideos[i].src : undefined,
          videoPosterUrl: hasVideo ? adVideos[i].poster : undefined,
          videoDuration: hasVideo ? adVideos[i].duration : undefined,
          videoWidth: hasVideo ? adVideos[i].width : undefined,
          videoHeight: hasVideo ? adVideos[i].height : undefined,
        });
      }

      return {
        totalResultsText,
        totalResultsCount,
        rawAds,
        libraryIds,
        advertisers,
        adCopyBlocks,
        activeStatuses,
        landingDomains,
        headlines,
        adImages,
        adVideos,
      };
    }, this.options.maxAds);

    // Convert raw ads to MetaAd format
    const metaAds: MetaAd[] = data.rawAds.map(raw => ({
      source: 'meta' as const,
      advertiser_name: raw.advertiserName,
      creative_text: raw.creativeText,
      headline: raw.headline,
      description: raw.description,
      cta: raw.cta,
      landing_url: raw.landingUrl,
      first_seen: raw.startDate,
      last_seen: raw.endDate,
      is_active: raw.isActive,
      media_type: (raw.mediaType || 'unknown') as 'image' | 'video' | 'carousel' | 'unknown',
      impression_count: this._normalizeImpression(raw.impressions),
      raw_payload: {
        library_id: raw.libraryId,
        platforms: raw.platforms,
        scraped_by: 'playwright',
        landing_domain: raw.landingDomain,
        image_url: raw.imageUrl,
        video_url: raw.videoUrl,
        video_poster_url: raw.videoPosterUrl,
        video_duration: raw.videoDuration,
        video_width: raw.videoWidth,
        video_height: raw.videoHeight,
      },
    }));

    return {
      totalResultsText: data.totalResultsText,
      totalResultsCount: data.totalResultsCount,
      rawAds: data.rawAds,
      metaAds,
    };
  }

  private _normalizeImpression(
    raw?: string
  ): 'low' | 'medium' | 'high' | 'very_high' | undefined {
    if (!raw) return undefined;
    const lower = raw.toLowerCase();
    if (lower.includes('very high')) return 'very_high';
    if (lower.includes('high')) return 'high';
    if (lower.includes('medium')) return 'medium';
    if (lower.includes('low')) return 'low';
    return undefined;
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  //  Filter bar UI interaction methods
  //  These manipulate the live page controls shown in the
  //  top bar: [Country▼] [Ad category▼] [Search...] [Sort▼]
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  /**
   * Change the search query by interacting with the search input.
   * Clears existing text, types the new query, and presses Enter.
   */
  async changeSearch(page: Page, query: string): Promise<void> {
    const searchInput = page.locator('input[type="search"][placeholder="Search by keyword or advertiser"]');
    if (!(await searchInput.isVisible({ timeout: 3000 }))) {
      // Fallback selector
      const fallback = page.locator('input[placeholder*="keyword"]');
      await fallback.click();
      await fallback.fill(query);
      await fallback.press('Enter');
    } else {
      await searchInput.click();
      await searchInput.fill(query);
      await searchInput.press('Enter');
    }
    await page.waitForTimeout(this.options.pageLoadDelay);
  }

  /**
   * Clear the search input by clicking the ✕ button.
   */
  async clearSearch(page: Page): Promise<void> {
    const clearBtn = page.locator('div[role="button"][aria-label="Clear"]');
    if (await clearBtn.isVisible({ timeout: 2000 })) {
      await clearBtn.click();
      await page.waitForTimeout(1000);
    }
  }

  /**
   * Select a country from the country dropdown.
   * @param countryName Full country name, e.g. "United Kingdom", "Germany"
   */
  async selectCountry(page: Page, countryName: string): Promise<void> {
    // Find the country combobox (first combobox on the page)
    const countryCombo = page.locator('div[role="combobox"]').first();
    await countryCombo.click();
    await page.waitForTimeout(500);

    // Type in the country search input
    const countrySearch = page.locator('input[placeholder="Search for country"]');
    if (await countrySearch.isVisible({ timeout: 2000 })) {
      await countrySearch.fill(countryName);
      await page.waitForTimeout(1000);
      // Click the matching option
      const option = page.locator(`div[role="option"]:has-text("${countryName}")`).first();
      if (await option.isVisible({ timeout: 2000 })) {
        await option.click();
      } else {
        // Try clicking by text match in the dropdown
        await page.locator(`text="${countryName}"`).first().click();
      }
    }
    await page.waitForTimeout(this.options.pageLoadDelay);
  }

  /**
   * Select an ad category by modifying the URL param and reloading.
   * FB's custom popup doesn't respond reliably to JS clicks,
   * so URL navigation is the most dependable approach.
   * @param category URL param value: 'all' | 'political_and_issue_ads' | 'housing' | 'employment' | 'credit'
   */
  async selectAdCategory(page: Page, category: 'all' | 'political_and_issue_ads' | 'housing' | 'employment' | 'credit'): Promise<void> {
    await page.evaluate((cat: string) => {
      const url = new URL(window.location.href);
      url.searchParams.set('ad_type', cat);
      window.location.href = url.toString();
    }, category);
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(this.options.pageLoadDelay);
  }

  /**
   * Change the sort order.
   * @param sortOption 'impressions' for "Impressions: high to low",
   *   or 'recent' for "Most recent"
   */
  async selectSort(page: Page, sortOption: 'impressions' | 'recent'): Promise<void> {
    // Find the sort combobox
    const combos = page.locator('div[role="combobox"]');
    const count = await combos.count();
    for (let i = 0; i < count; i++) {
      const text = await combos.nth(i).innerText();
      if (text.includes('Sort by')) {
        await combos.nth(i).click();
        break;
      }
    }
    await page.waitForTimeout(1000);

    // Click the matching sort option
    const label = sortOption === 'impressions'
      ? 'Impressions: high to low'
      : 'Most recent';
    const option = page.locator(`div[role="option"]:has-text("${label}")`).first();
    if (await option.isVisible({ timeout: 2000 })) {
      await option.click();
    } else {
      await page.getByText(label).first().click();
    }
    await page.waitForTimeout(this.options.pageLoadDelay);
  }

  /**
   * Remove the active status filter chip (the "Active status: Active ads ✕" pill).
   * After removal, both active and inactive ads will show.
   */
  async removeActiveStatusFilter(page: Page): Promise<void> {
    // Find the chip area containing "Active status:" then click its Remove button
    const removeBtn = await page.evaluate(() => {
      const allDivs = document.querySelectorAll('div');
      for (let i = 0; i < allDivs.length; i++) {
        const txt = (allDivs[i].innerText || '').trim();
        if (txt.startsWith('Active status:') && txt.includes('Remove')) {
          // Find the Remove button child
          const children = allDivs[i].querySelectorAll('div[role="none"]');
          for (let c = 0; c < children.length; c++) {
            if ((children[c].textContent || '').includes('Remove')) {
              (children[c] as HTMLElement).click();
              return true;
            }
          }
        }
      }
      return false;
    });
    if (removeBtn) {
      await page.waitForTimeout(this.options.pageLoadDelay);
    }
  }

  /**
   * Read the current state of all filter bar controls on the page.
   * Returns the current values for country, ad category, search query,
   * sort order, and all active filter chips.
   */
  async readFilterState(page: Page): Promise<{
    country: string;
    adCategory: string;
    searchQuery: string;
    sortOrder: string;
    activeFilters: string[];
    totalResults: string;
  }> {
    return page.evaluate(() => {
      const combos = document.querySelectorAll('[role="combobox"]');
      let country = '';
      let adCategory = '';
      let sortOrder = '';
      for (let c = 0; c < combos.length; c++) {
        const txt = (combos[c].textContent || '').trim();
        if (txt.includes('United') || txt.includes('Kingdom') || txt.includes('Germany') || txt.includes('Canada') || txt.includes('States')) {
          country = txt.replace(/[\u200B\u200C\u200D\uFEFF]/g, '').trim();
        } else if (txt.includes('ads') || txt.includes('Issues') || txt.includes('Housing') || txt.includes('Employment') || txt.includes('Financial')) {
          adCategory = txt.replace(/[\u200B\u200C\u200D\uFEFF]/g, '').trim();
        } else if (txt.includes('Sort by')) {
          sortOrder = txt.replace(/[\u200B\u200C\u200D\uFEFF]/g, '').replace('Sort by', '').trim();
        }
      }

      const searchEl = document.querySelector('input[type="search"]') as HTMLInputElement | null;
      const searchQuery = searchEl?.value || '';

      // All filter chips: Active status, Platform, Language, Date range
      const activeFilters: string[] = [];
      const bodyText = document.body.innerText;
      const chipPatterns = [
        /Active status:\s*\S+ ads/g,
        /Platform:\s*[^\n]+?(?=\s*Remove)/g,
        /Language:\s*[^\n]+?(?=\s*Remove)/g,
        /Impressions by date:\s*[^\n]+?(?=\s*Remove)/g,
      ];
      for (const pattern of chipPatterns) {
        const matches = bodyText.match(pattern) || [];
        for (const m of [...new Set(matches)]) {
          activeFilters.push(m.trim());
        }
      }

      const totalMatch = bodyText.match(/~?([\d,]+)\s+results?/i);
      const totalResults = totalMatch ? totalMatch[0] : '';

      return { country, adCategory, searchQuery, sortOrder, activeFilters, totalResults };
    });
  }

  /**
   * Click "Clear all" to remove all active filter chips at once.
   * Only visible when multiple filters are active.
   */
  async clearAllFilters(page: Page): Promise<void> {
    const cleared = await page.evaluate(() => {
      const allEls = document.querySelectorAll('div, span');
      for (let i = 0; i < allEls.length; i++) {
        const txt = (allEls[i] as HTMLElement).innerText?.trim() || '';
        const rect = allEls[i].getBoundingClientRect();
        if (txt === 'Clear all' && rect.y > 200 && rect.y < 400 && rect.height > 10 && rect.height < 50) {
          (allEls[i] as HTMLElement).click();
          return true;
        }
      }
      return false;
    });
    if (cleared) {
      await page.waitForTimeout(this.options.pageLoadDelay);
    }
  }

  /**
   * Remove a specific filter chip by its text pattern.
   * @param chipText Partial text to match, e.g. "Platform:", "Language:", "Active status:", "Impressions by date:"
   */
  async removeFilterChip(page: Page, chipText: string): Promise<void> {
    const removed = await page.evaluate((text: string) => {
      const allDivs = document.querySelectorAll('div');
      for (let i = 0; i < allDivs.length; i++) {
        const txt = (allDivs[i].innerText || '').trim();
        if (txt.includes(text) && txt.includes('Remove') && txt.length < 200) {
          const removeBtn = allDivs[i].querySelectorAll('div[role="none"]');
          for (let c = 0; c < removeBtn.length; c++) {
            if ((removeBtn[c].textContent || '').includes('Remove')) {
              (removeBtn[c] as HTMLElement).click();
              return true;
            }
          }
        }
      }
      return false;
    }, chipText);
    if (removed) {
      await page.waitForTimeout(this.options.pageLoadDelay);
    }
  }

  // ── Filters Panel methods ─────────────────────────────────────

  /**
   * Open the Filters panel dialog by clicking the "Filters" button.
   */
  async openFiltersPanel(page: Page): Promise<void> {
    await page.evaluate(() => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      while (walker.nextNode()) {
        if (walker.currentNode.textContent?.trim() === 'Filters') {
          let target = walker.currentNode.parentElement as HTMLElement | null;
          for (let i = 0; i < 5 && target?.parentElement; i++) {
            target = target.parentElement as HTMLElement;
            const r = target.getBoundingClientRect();
            if (r.width > 50 && r.height > 25 && r.y > 150 && r.y < 300) {
              target.click();
              return;
            }
          }
          walker.currentNode.parentElement?.click();
          return;
        }
      }
    });
    await page.waitForTimeout(this.options.pageLoadDelay);
  }

  /**
   * Close the Filters panel dialog via the Close (✕) button.
   */
  async closeFiltersPanel(page: Page): Promise<void> {
    await page.evaluate(() => {
      const allEls = document.querySelectorAll('*');
      for (let i = 0; i < allEls.length; i++) {
        if (allEls[i].getAttribute('role') === 'button' && (allEls[i].textContent || '').trim().includes('Close')) {
          const r = allEls[i].getBoundingClientRect();
          if (r.y > 150 && r.y < 280 && r.x > 900) {
            (allEls[i] as HTMLElement).click();
            return;
          }
        }
      }
    });
    await page.waitForTimeout(500);
  }

  /**
   * Read the current state of all Filters panel fields.
   * The panel must already be open.
   */
  async readFiltersPanelState(page: Page): Promise<{
    language: string;
    advertiser: string;
    platform: string;
    mediaType: string;
    activeStatus: string;
    dateFrom: string;
    dateTo: string;
  }> {
    return page.evaluate(() => {
      const combos = document.querySelectorAll('div[role="combobox"]');
      const state = { language: '', advertiser: '', platform: '', mediaType: '', activeStatus: '', dateFrom: '', dateTo: '' };
      for (let c = 0; c < combos.length; c++) {
        const txt = (combos[c].textContent || '').replace(/[\u200B]/g, '').trim();
        const r = combos[c].getBoundingClientRect();
        if (r.x < 400) continue;
        if (r.y > 260 && r.y < 320) state.language = txt;
        else if (r.y > 340 && r.y < 395) state.advertiser = txt;
        else if (r.y > 410 && r.y < 470) state.platform = txt;
        else if (r.y > 490 && r.y < 550) state.mediaType = txt;
        else if (r.y > 560 && r.y < 620) state.activeStatus = txt;
      }
      const dateInputs = document.querySelectorAll('input[placeholder="mm/dd/yyyy"]') as NodeListOf<HTMLInputElement>;
      if (dateInputs[0]) state.dateFrom = dateInputs[0].value;
      if (dateInputs[1]) state.dateTo = dateInputs[1].value;
      return state;
    });
  }

  /**
   * Select an option from a Filters panel dropdown.
   * The panel must already be open.
   * @param field Which dropdown: language, advertiser, platform, mediaType, activeStatus
   * @param optionLabel The visible option text (e.g. "English", "Facebook", "Videos")
   */
  async selectFiltersPanelOption(
    page: Page,
    field: 'language' | 'advertiser' | 'platform' | 'mediaType' | 'activeStatus',
    optionLabel: string
  ): Promise<void> {
    const yRanges: Record<string, [number, number]> = {
      language: [260, 320],
      advertiser: [340, 395],
      platform: [410, 470],
      mediaType: [490, 550],
      activeStatus: [560, 620],
    };
    const [yMin, yMax] = yRanges[field];

    // Click the combobox to open it
    await page.evaluate(({ yMin, yMax }) => {
      const combos = document.querySelectorAll('div[role="combobox"]');
      for (let c = 0; c < combos.length; c++) {
        const r = combos[c].getBoundingClientRect();
        if (r.x > 400 && r.y > yMin && r.y < yMax) {
          (combos[c] as HTMLElement).click();
          return;
        }
      }
    }, { yMin, yMax });

    await page.waitForTimeout(600);

    // Click the matching option
    await page.evaluate((label: string) => {
      const opts = document.querySelectorAll('[role="option"]');
      for (let o = 0; o < opts.length; o++) {
        const txt = (opts[o].textContent || '').trim();
        if (txt === label || txt.startsWith(label)) {
          (opts[o] as HTMLElement).click();
          return;
        }
      }
    }, optionLabel);

    await page.waitForTimeout(300);
  }

  /**
   * Type a search term in the Advertiser combobox search input.
   * The panel must already be open.
   */
  async searchFiltersPanelAdvertiser(page: Page, searchTerm: string): Promise<void> {
    // First open the advertiser combobox
    await page.evaluate(() => {
      const combos = document.querySelectorAll('div[role="combobox"]');
      for (let c = 0; c < combos.length; c++) {
        const r = combos[c].getBoundingClientRect();
        const txt = (combos[c].textContent || '').trim();
        if (r.x > 400 && (txt.includes('advertisers') || txt.includes('advertiser'))) {
          (combos[c] as HTMLElement).click();
          return;
        }
      }
    });

    await page.waitForTimeout(600);

    // Type into the search input
    await page.evaluate((term: string) => {
      const inputs = document.querySelectorAll('input[type="text"]') as NodeListOf<HTMLInputElement>;
      for (let i = 0; i < inputs.length; i++) {
        const r = inputs[i].getBoundingClientRect();
        if (r.y > 380 && r.y < 450 && r.x > 400) {
          inputs[i].focus();
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
          setter.call(inputs[i], term);
          inputs[i].dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
      }
    }, searchTerm);

    await page.waitForTimeout(800);
  }

  /**
   * Set a date field in the Filters panel.
   * The panel must already be open.
   * @param which 'from' or 'to'
   * @param dateStr Date string in the input's expected format (e.g. "01/01/2025" or "Jan 1, 2025")
   */
  async setFiltersPanelDate(page: Page, which: 'from' | 'to', dateStr: string): Promise<void> {
    const index = which === 'from' ? 0 : 1;
    await page.evaluate(({ idx, val }) => {
      const inputs = document.querySelectorAll('input[placeholder="mm/dd/yyyy"]') as NodeListOf<HTMLInputElement>;
      const el = inputs[idx];
      if (!el) return;
      el.focus();
      el.select();
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
    }, { idx: index, val: dateStr });
    await page.waitForTimeout(300);
  }

  /**
   * Click "Apply N filter(s)" to apply all Filters panel selections.
   * The panel must already be open.
   */
  async applyFiltersPanel(page: Page): Promise<void> {
    await page.evaluate(() => {
      const allDivs = document.querySelectorAll('div[role="none"]');
      for (let a = 0; a < allDivs.length; a++) {
        const t = ((allDivs[a] as HTMLElement).innerText || '').trim();
        if (t.includes('Apply') && t.includes('filter')) {
          (allDivs[a] as HTMLElement).click();
          return;
        }
      }
    });
    await page.waitForTimeout(this.options.pageLoadDelay);
  }

  /**
   * Click "Clear all" inside the Filters panel to reset all fields.
   * The panel must already be open.
   */
  async clearFiltersPanel(page: Page): Promise<void> {
    await page.evaluate(() => {
      const allDivs = document.querySelectorAll('div[role="none"]');
      for (let a = 0; a < allDivs.length; a++) {
        const t = ((allDivs[a] as HTMLElement).innerText || '').trim();
        const r = allDivs[a].getBoundingClientRect();
        if (t === 'Clear all' && r.y > 700) {
          (allDivs[a] as HTMLElement).click();
          return;
        }
      }
    });
    await page.waitForTimeout(500);
  }
}

/**
 * Convenience function — scrape once and return results without managing lifecycle.
 */
export async function scrapeAdLibrary(
  filters: AdLibraryFilters,
  options: ScraperOptions = {}
): Promise<PlaywrightScrapeResult> {
  const scraper = new PlaywrightAdLibraryScraper(options);
  try {
    return await scraper.scrape(filters);
  } finally {
    await scraper.close();
  }
}
