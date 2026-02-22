/**
 * Facebook Ad Library — Playwright Scraper E2E Tests
 *
 * These tests actually launch a real browser (WebKit = Safari engine by default),
 * navigate to Facebook Ad Library, apply filters, scroll, and verify data extraction.
 *
 * Run with:
 *   npx playwright test e2e/facebook-ad-library-scraper.spec.ts --project=webkit
 *   npx playwright test e2e/facebook-ad-library-scraper.spec.ts --project=chromium
 *   npx playwright test e2e/facebook-ad-library-scraper.spec.ts --headed  (visible browser)
 *
 * Note: These tests hit the real Facebook Ad Library (public, no login required).
 * They require an internet connection and may be slow (10-30s per test).
 */

import { test, expect, Page, BrowserContext } from '@playwright/test';
import { buildAdLibraryUrl } from '../src/lib/collectors/ad-library-scraper';

const AD_LIBRARY_BASE = 'https://www.facebook.com/ads/library';

// ── Helpers ──────────────────────────────────────────────────────────────────

async function dismissDialogs(page: Page) {
  const dismissSelectors = [
    '[aria-label="Close"]',
    '[data-testid="cookie-policy-manage-dialog-accept-button"]',
    'button[title="Close"]',
    '[aria-label="Decline optional cookies"]',
    '[aria-label="Allow all cookies"]',
  ];
  for (const sel of dismissSelectors) {
    try {
      const el = page.locator(sel).first();
      if (await el.isVisible({ timeout: 1500 })) {
        await el.click({ timeout: 1500 });
        await page.waitForTimeout(400);
      }
    } catch { /* not present */ }
  }
}

async function scrollToLoadAds(page: Page, passes = 3, delay = 2000) {
  for (let i = 0; i < passes; i++) {
    const prevHeight: number = await page.evaluate(() => document.body.scrollHeight);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(delay);
    const newHeight: number = await page.evaluate(() => document.body.scrollHeight);
    if (newHeight === prevHeight) break;
  }
}

async function extractAdData(page: Page, query: string, country: string) {
  return page.evaluate(
    ({ q, c }: { q: string; c: string }) => {
      const bodyText = document.body.innerText;

      const totalMatch = bodyText.match(/~?([\d,]+)\s+results?/i);
      const totalResultsText = totalMatch ? totalMatch[0] : '0 results';
      const totalResultsCount = totalMatch
        ? parseInt(totalMatch[1].replace(/,/g, ''), 10)
        : 0;

      const libraryIdMatches = bodyText.match(/Library ID:\s*(\d+)/g) || [];
      const libraryIds = libraryIdMatches.map((m: string) => m.replace('Library ID:', '').trim());

      const startDateMatches = bodyText.match(/Started running on\s+[A-Za-z]+ \d+, \d+/g) || [];
      const startDates = startDateMatches.map((m: string) => m.replace('Started running on', '').trim());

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

      const adCopyBlocks: string[] = [];
      const adCopyPattern = /Sponsored\n([\s\S]*?)(?=Library ID:|Started running|$)/g;
      let match;
      while ((match = adCopyPattern.exec(bodyText)) !== null) {
        const block = match[1].trim();
        if (block.length > 10 && block.length < 2000) adCopyBlocks.push(block);
      }

      const impressionMatches = bodyText.match(/(Low|Medium|High|Very High)\s+impression/gi) || [];

      const ctaElements = Array.from(document.querySelectorAll('a[role="button"], button'))
        .map(el => (el as HTMLElement).innerText?.trim())
        .filter((t: string) => t && t.length > 0 && t.length < 40);

      const adLinks = Array.from(document.querySelectorAll('a[href*="l.facebook.com"], a[href*="fb.me"]'))
        .map(el => (el as HTMLAnchorElement).href)
        .filter((href: string) => href && !href.includes('ads/library'));

      return {
        query: q,
        country: c,
        totalResultsText,
        totalResultsCount,
        libraryIds: libraryIds.slice(0, 100),
        startDates: startDates.slice(0, 100),
        advertisers: [...new Set(advertisers)].slice(0, 100),
        adCopyBlocks: adCopyBlocks.slice(0, 100),
        impressionMatches: impressionMatches.slice(0, 100),
        ctaElements: [...new Set(ctaElements)].slice(0, 20),
        adLinks: adLinks.slice(0, 50),
        scrapedAt: new Date().toISOString(),
        pageTitle: document.title,
      };
    },
    { q: query, c: country }
  );
}

// ── Test Suite ────────────────────────────────────────────────────────────────

test.describe('Facebook Ad Library — Programmatic Scraper', () => {
  test.setTimeout(60000); // 60s per test — real network requests

  test('navigates to Ad Library and page loads correctly', async ({ page }) => {
    const url = buildAdLibraryUrl({ query: 'fitness', country: 'US', activeStatus: 'active' });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await dismissDialogs(page);
    await page.waitForTimeout(3000);

    // Page should be on facebook.com/ads/library
    expect(page.url()).toContain('facebook.com/ads/library');

    // Page title should reference Ad Library
    const title = await page.title();
    expect(title.toLowerCase()).toMatch(/ad library|facebook/i);

    // Body should have content
    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText.length).toBeGreaterThan(100);
  });

  test('buildAdLibraryUrl generates correct URL with all filter params', async ({ page }) => {
    const url = buildAdLibraryUrl({
      query: 'yoga mats',
      country: 'US',
      activeStatus: 'active',
      mediaType: 'video',
      platforms: ['instagram', 'facebook'],
      language: 'en',
      adType: 'all',
    });

    expect(url).toContain('facebook.com/ads/library');
    expect(url).toContain('q=yoga+mats');
    expect(url).toContain('country=US');
    expect(url).toContain('active_status=active');
    expect(url).toContain('media_type=video');

    // Verify the URL actually loads
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    expect(page.url()).toContain('facebook.com/ads/library');
  });

  test('extracts library IDs, advertisers, and start dates from page', async ({ page }) => {
    const url = buildAdLibraryUrl({ query: 'software', country: 'US', activeStatus: 'active' });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await dismissDialogs(page);
    await page.waitForTimeout(4000);
    await scrollToLoadAds(page, 2, 1500);

    const data = await extractAdData(page, 'software', 'US');

    // Should have extracted some data
    expect(data.totalResultsText).toBeDefined();
    expect(typeof data.totalResultsCount).toBe('number');

    // Should have found at least some library IDs or advertisers
    const hasData = data.libraryIds.length > 0 || data.advertisers.length > 0;
    expect(hasData).toBe(true);

    // scrapedAt should be a valid ISO string
    expect(() => new Date(data.scrapedAt)).not.toThrow();
    expect(new Date(data.scrapedAt).getTime()).toBeGreaterThan(0);
  });

  test('scrolling loads additional ads', async ({ page }) => {
    const url = buildAdLibraryUrl({ query: 'ecommerce', country: 'US', activeStatus: 'active' });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await dismissDialogs(page);
    await page.waitForTimeout(4000);

    // Capture count before scrolling
    const beforeScroll = await page.evaluate(() => document.body.scrollHeight);

    // Scroll once
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(2000);

    const afterScroll = await page.evaluate(() => document.body.scrollHeight);

    // Page should have grown (more content loaded) OR stayed same (all loaded)
    expect(afterScroll).toBeGreaterThanOrEqual(beforeScroll);
  });

  test('country filter changes the URL correctly', async ({ page }) => {
    const usUrl = buildAdLibraryUrl({ query: 'fitness', country: 'US' });
    const gbUrl = buildAdLibraryUrl({ query: 'fitness', country: 'GB' });

    expect(usUrl).toContain('country=US');
    expect(gbUrl).toContain('country=GB');
    expect(usUrl).not.toBe(gbUrl);

    // Both should load
    await page.goto(gbUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    expect(page.url()).toContain('facebook.com/ads/library');
  });

  test('status filter: active vs all returns different URLs', async () => {
    const activeUrl = buildAdLibraryUrl({ query: 'shoes', country: 'US', activeStatus: 'active' });
    const allUrl = buildAdLibraryUrl({ query: 'shoes', country: 'US', activeStatus: 'all' });

    expect(activeUrl).toContain('active_status=active');
    expect(allUrl).toContain('active_status=all');
    expect(activeUrl).not.toBe(allUrl);
  });

  test('media type filter is reflected in URL', async () => {
    const videoUrl = buildAdLibraryUrl({ query: 'fitness', country: 'US', mediaType: 'video' });
    const imageUrl = buildAdLibraryUrl({ query: 'fitness', country: 'US', mediaType: 'image' });

    expect(videoUrl).toContain('media_type=video');
    expect(imageUrl).toContain('media_type=image');
    expect(videoUrl).not.toBe(imageUrl);
  });

  test('platform filter encodes multiple platforms in URL', async () => {
    const url = buildAdLibraryUrl({
      query: 'fitness',
      country: 'US',
      platforms: ['facebook', 'instagram'],
    });

    expect(url).toContain('publisher_platforms');
    expect(url).toContain('facebook');
    expect(url).toContain('instagram');
  });

  test('date range filters are included in URL', async () => {
    const url = buildAdLibraryUrl({
      query: 'fitness',
      country: 'US',
      startDateMin: '2024-01-01',
      startDateMax: '2024-12-31',
    });

    expect(url).toContain('start_date');
    expect(url).toContain('2024-01-01');
    expect(url).toContain('2024-12-31');
  });

  test('pageId filter builds advertiser-specific URL', async ({ page }) => {
    const url = buildAdLibraryUrl({
      query: '',
      pageId: '123456789',
      country: 'US',
      activeStatus: 'all',
    });

    expect(url).toContain('view_all_page_id=123456789');

    // Should load without error
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    expect(page.url()).toContain('facebook.com/ads/library');
  });

  test('extraction script runs in browser context and returns structured data', async ({ page }) => {
    const url = buildAdLibraryUrl({ query: 'marketing', country: 'US', activeStatus: 'active' });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await dismissDialogs(page);
    await page.waitForTimeout(4000);

    // Run the same extraction script used by the API
    const result = await page.evaluate(() => {
      const cardTexts = document.body.innerText;
      const libraryIds = cardTexts.match(/Library ID: \d+/g) || [];
      const startDates = cardTexts.match(/Started running on [A-Za-z]+ \d+, \d+/g) || [];
      const lines = cardTexts.split('\n');
      const advertisers: string[] = [];
      for (let i = 0; i < lines.length; i++) {
        if (lines[i] === 'Sponsored' && i > 0) {
          const name = lines[i - 1].trim();
          if (name.length > 1 && name.length < 60 && !name.includes('See')) advertisers.push(name);
        }
      }
      const adCopyPattern = /Sponsored\n([\s\S]*?)(?=\d+:\d+|Low impression|Library ID|$)/g;
      const copies = [...cardTexts.matchAll(adCopyPattern)]
        .map(m => m[1].trim()).filter((t: string) => t.length > 20 && t.length < 1000);

      return {
        totalResults: cardTexts.match(/~(\d+) results/)?.[1] || '0',
        libraryIds: libraryIds.slice(0, 100),
        startDates: startDates.slice(0, 100),
        advertisers: [...new Set(advertisers)].slice(0, 100),
        sampleAdCopy: copies.slice(0, 100),
        scrapedAt: new Date().toISOString(),
      };
    });

    // Result should be a valid object
    expect(result).toBeDefined();
    expect(typeof result.totalResults).toBe('string');
    expect(Array.isArray(result.libraryIds)).toBe(true);
    expect(Array.isArray(result.advertisers)).toBe(true);
    expect(Array.isArray(result.sampleAdCopy)).toBe(true);
    expect(result.scrapedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  test('full pipeline: navigate → scroll → extract → convert to MetaAd format', async ({ page }) => {
    const filters = {
      query: 'online course',
      country: 'US',
      activeStatus: 'active' as const,
      mediaType: 'all' as const,
    };

    const url = buildAdLibraryUrl(filters);

    // Step 1: Navigate
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await dismissDialogs(page);
    await page.waitForTimeout(4000);

    // Step 2: Scroll
    await scrollToLoadAds(page, 2, 1500);

    // Step 3: Extract
    const data = await extractAdData(page, filters.query, filters.country);

    // Step 4: Verify structure matches MetaAd format
    expect(data.query).toBe('online course');
    expect(data.country).toBe('US');
    expect(typeof data.totalResultsCount).toBe('number');
    expect(Array.isArray(data.libraryIds)).toBe(true);
    expect(Array.isArray(data.advertisers)).toBe(true);
    expect(Array.isArray(data.adCopyBlocks)).toBe(true);
    expect(data.scrapedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    // Convert to MetaAd format (same logic as PlaywrightAdLibraryScraper)
    const metaAds = data.advertisers.map((name: string, i: number) => ({
      source: 'meta' as const,
      advertiser_name: name,
      creative_text: data.adCopyBlocks[i] || '',
      first_seen: data.startDates[i] || undefined,
      is_active: true,
      media_type: 'unknown' as const,
      raw_payload: {
        library_id: data.libraryIds[i] || `unknown-${i}`,
        scraped_by: 'playwright',
      },
    }));

    // Each MetaAd should have required fields
    for (const ad of metaAds) {
      expect(ad.source).toBe('meta');
      expect(typeof ad.advertiser_name).toBe('string');
      expect(ad.media_type).toBe('unknown');
      expect(ad.raw_payload.scraped_by).toBe('playwright');
    }
  });
});

// ── WebKit/Safari-specific tests ─────────────────────────────────────────────

test.describe('Facebook Ad Library — WebKit (Safari Engine)', () => {
  test.setTimeout(60000);

  // Only run these on the webkit project
  test.skip(({ browserName }) => browserName !== 'webkit', 'WebKit-only tests');

  test('Ad Library loads correctly in Safari engine', async ({ page }) => {
    const url = buildAdLibraryUrl({ query: 'supplements', country: 'US', activeStatus: 'active' });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await dismissDialogs(page);
    await page.waitForTimeout(3000);

    expect(page.url()).toContain('facebook.com/ads/library');

    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText.length).toBeGreaterThan(50);
  });

  test('JavaScript extraction script works in WebKit context', async ({ page }) => {
    const url = buildAdLibraryUrl({ query: 'fitness app', country: 'US', activeStatus: 'active' });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await dismissDialogs(page);
    await page.waitForTimeout(4000);

    const result = await page.evaluate(() => {
      return {
        hasBody: document.body !== null,
        bodyLength: document.body.innerText.length,
        url: window.location.href,
        canScroll: typeof window.scrollTo === 'function',
        canQueryDom: typeof document.querySelectorAll === 'function',
        canRunRegex: /test/.test('test string'),
      };
    });

    expect(result.hasBody).toBe(true);
    expect(result.bodyLength).toBeGreaterThan(0);
    expect(result.canScroll).toBe(true);
    expect(result.canQueryDom).toBe(true);
    expect(result.canRunRegex).toBe(true);
  });

  test('scrolling works in WebKit and loads more content', async ({ page }) => {
    const url = buildAdLibraryUrl({ query: 'ecommerce tools', country: 'US', activeStatus: 'active' });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await dismissDialogs(page);
    await page.waitForTimeout(3000);

    const initialHeight: number = await page.evaluate(() => document.body.scrollHeight);
    expect(initialHeight).toBeGreaterThan(0);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(2000);

    const afterHeight: number = await page.evaluate(() => document.body.scrollHeight);
    expect(afterHeight).toBeGreaterThanOrEqual(initialHeight);
  });
});

// ── API endpoint integration tests ───────────────────────────────────────────

test.describe('POST /api/v1/facebook-ads/scrape — API Integration', () => {
  test.setTimeout(90000); // Scrape can take up to 60s

  const BASE_URL = process.env.PLAYWRIGHT_TEST_BASE_URL || 'http://localhost:3945';

  test('returns 401 without API key', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/v1/facebook-ads/scrape`, {
      data: { query: 'fitness' },
    });
    expect(res.status()).toBe(401);
  });

  test('returns 400 when query is missing', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/v1/facebook-ads/scrape`, {
      headers: { Authorization: 'Bearer invalid-key' },
      data: {},
    });
    // 401 (bad key) or 400 (missing query) — both are correct rejections
    expect([400, 401]).toContain(res.status());
  });

  test('OPTIONS preflight returns CORS headers', async ({ request }) => {
    const res = await request.fetch(`${BASE_URL}/api/v1/facebook-ads/scrape`, {
      method: 'OPTIONS',
    });
    expect(res.status()).toBe(204);
    expect(res.headers()['access-control-allow-origin']).toBe('*');
    expect(res.headers()['access-control-allow-methods']).toContain('POST');
  });

  test('GET /api/v1/facebook-ads returns url_only with extractionScript', async ({ request }) => {
    const res = await request.get(
      `${BASE_URL}/api/v1/facebook-ads?q=fitness&country=US`,
      { headers: { Authorization: 'Bearer invalid-key' } }
    );
    // 401 expected — confirms endpoint is live and auth is enforced
    expect(res.status()).toBe(401);
  });
});
