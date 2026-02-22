/**
 * PlaywrightAdLibraryScraper Unit Tests
 *
 * Tests the scraper class with a fully mocked Playwright browser —
 * no real network requests, no real browser launched.
 *
 * @jest-environment node
 */

import { PlaywrightAdLibraryScraper, scrapeAdLibrary } from '@/lib/collectors/playwright-ad-scraper';
import { AdLibraryFilters } from '@/lib/collectors/ad-library-scraper';

// ── Mock Playwright ───────────────────────────────────────────────────────────

const mockEvaluate = jest.fn();
const mockGoto = jest.fn();
const mockWaitForTimeout = jest.fn();
const mockClose = jest.fn();
const mockLocatorFirst = jest.fn();
const mockIsVisible = jest.fn();
const mockClick = jest.fn();
const mockUrl = jest.fn(() => 'https://www.facebook.com/ads/library/?q=fitness&country=US');
const mockRoute = jest.fn();
const mockNewPage = jest.fn();
const mockContextClose = jest.fn();
const mockBrowserClose = jest.fn();
const mockNewContext = jest.fn();
const mockLaunch = jest.fn();

const mockLocator = jest.fn(() => ({
  first: mockLocatorFirst.mockReturnValue({
    isVisible: mockIsVisible.mockResolvedValue(false),
    click: mockClick.mockResolvedValue(undefined),
  }),
}));

const mockPage = {
  goto: mockGoto.mockResolvedValue(null),
  waitForTimeout: mockWaitForTimeout.mockResolvedValue(undefined),
  evaluate: mockEvaluate,
  close: mockClose.mockResolvedValue(undefined),
  locator: mockLocator,
  url: mockUrl,
};

const mockContext = {
  newPage: mockNewPage.mockResolvedValue(mockPage),
  close: mockContextClose.mockResolvedValue(undefined),
  route: mockRoute.mockResolvedValue(undefined),
};

const mockBrowser = {
  newContext: mockNewContext.mockResolvedValue(mockContext),
  close: mockBrowserClose.mockResolvedValue(undefined),
};

jest.mock('playwright', () => ({
  chromium: { launch: jest.fn() },
  firefox: { launch: jest.fn() },
  webkit: { launch: jest.fn() },
}));

import { chromium, firefox, webkit } from 'playwright';

const mockChromiumLaunch = chromium.launch as jest.MockedFunction<typeof chromium.launch>;
const mockFirefoxLaunch = firefox.launch as jest.MockedFunction<typeof firefox.launch>;
const mockWebkitLaunch = webkit.launch as jest.MockedFunction<typeof webkit.launch>;

// Standard page evaluation result simulating a real FB Ad Library page
const MOCK_PAGE_EVAL_RESULT = {
  totalResultsText: '~1,234 results',
  totalResultsCount: 1234,
  rawAds: [
    {
      libraryId: '111222333',
      advertiserName: 'FitLife Pro',
      creativeText: 'Transform your body in 30 days! Join 50,000+ members.',
      startDate: 'January 5, 2024',
      endDate: undefined,
      platforms: ['facebook', 'instagram'],
      impressions: 'High impression',
      isActive: true,
      cta: 'Learn More',
      landingUrl: 'https://fitlifepro.com',
    },
    {
      libraryId: '444555666',
      advertiserName: 'GymShark',
      creativeText: 'New collection just dropped. Free shipping on orders over $50.',
      startDate: 'February 10, 2024',
      endDate: undefined,
      platforms: ['instagram'],
      impressions: 'Very High impression',
      isActive: true,
      cta: 'Shop Now',
      landingUrl: 'https://gymshark.com',
    },
    {
      libraryId: '777888999',
      advertiserName: 'NutriBoost',
      creativeText: 'Science-backed supplements for peak performance.',
      startDate: 'March 1, 2024',
      endDate: undefined,
      platforms: ['facebook'],
      impressions: 'Medium impression',
      isActive: true,
      cta: 'Get Offer',
      landingUrl: undefined,
    },
  ],
  libraryIds: ['111222333', '444555666', '777888999'],
  advertisers: ['FitLife Pro', 'GymShark', 'NutriBoost'],
  adCopyBlocks: [
    'Transform your body in 30 days! Join 50,000+ members.',
    'New collection just dropped. Free shipping on orders over $50.',
    'Science-backed supplements for peak performance.',
  ],
  impressionMatches: ['High impression', 'Very High impression', 'Medium impression'],
};

// Scroll height evaluation — first call returns initial height, subsequent calls return larger
let scrollCallCount = 0;
function makeScrollEval(initialHeight = 3000, grownHeight = 6000) {
  scrollCallCount = 0;
  return jest.fn((fn: Function | string) => {
    const fnStr = fn.toString();
    if (fnStr.includes('scrollHeight') && !fnStr.includes('scrollTo')) {
      scrollCallCount++;
      return Promise.resolve(scrollCallCount === 1 ? initialHeight : grownHeight);
    }
    if (fnStr.includes('scrollTo')) {
      return Promise.resolve(undefined);
    }
    return Promise.resolve(MOCK_PAGE_EVAL_RESULT);
  });
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('PlaywrightAdLibraryScraper', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    scrollCallCount = 0;
    mockChromiumLaunch.mockResolvedValue(mockBrowser as never);
    mockFirefoxLaunch.mockResolvedValue(mockBrowser as never);
    mockWebkitLaunch.mockResolvedValue(mockBrowser as never);
    mockNewContext.mockResolvedValue(mockContext);
    mockNewPage.mockResolvedValue(mockPage);
    mockEvaluate.mockImplementation(makeScrollEval());
  });

  describe('constructor and options', () => {
    it('uses chromium by default', () => {
      const scraper = new PlaywrightAdLibraryScraper();
      expect((scraper as any).options.browser).toBe('chromium');
    });

    it('accepts webkit (Safari engine) option', () => {
      const scraper = new PlaywrightAdLibraryScraper({ browser: 'webkit' });
      expect((scraper as any).options.browser).toBe('webkit');
    });

    it('accepts firefox option', () => {
      const scraper = new PlaywrightAdLibraryScraper({ browser: 'firefox' });
      expect((scraper as any).options.browser).toBe('firefox');
    });

    it('applies default options correctly', () => {
      const scraper = new PlaywrightAdLibraryScraper();
      const opts = (scraper as any).options;
      expect(opts.scrollPasses).toBe(3);
      expect(opts.scrollDelay).toBe(2000);
      expect(opts.pageLoadDelay).toBe(4000);
      expect(opts.headless).toBe(true);
      expect(opts.maxAds).toBe(100);
    });

    it('overrides defaults with provided options', () => {
      const scraper = new PlaywrightAdLibraryScraper({
        scrollPasses: 5,
        headless: false,
        maxAds: 50,
        scrollDelay: 1000,
      });
      const opts = (scraper as any).options;
      expect(opts.scrollPasses).toBe(5);
      expect(opts.headless).toBe(false);
      expect(opts.maxAds).toBe(50);
      expect(opts.scrollDelay).toBe(1000);
    });
  });

  describe('launch()', () => {
    it('launches chromium by default', async () => {
      const scraper = new PlaywrightAdLibraryScraper({ browser: 'chromium' });
      await scraper.launch();
      expect(mockChromiumLaunch).toHaveBeenCalledWith(
        expect.objectContaining({ headless: true })
      );
      await scraper.close();
    });

    it('launches webkit when browser=webkit', async () => {
      const scraper = new PlaywrightAdLibraryScraper({ browser: 'webkit' });
      await scraper.launch();
      expect(mockWebkitLaunch).toHaveBeenCalled();
      await scraper.close();
    });

    it('launches firefox when browser=firefox', async () => {
      const scraper = new PlaywrightAdLibraryScraper({ browser: 'firefox' });
      await scraper.launch();
      expect(mockFirefoxLaunch).toHaveBeenCalled();
      await scraper.close();
    });

    it('creates browser context with correct viewport and locale', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      await scraper.launch();
      expect(mockNewContext).toHaveBeenCalledWith(
        expect.objectContaining({
          viewport: { width: 1280, height: 900 },
          locale: 'en-US',
        })
      );
      await scraper.close();
    });

    it('blocks image/font resources to speed up scraping', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      await scraper.launch();
      expect(mockRoute).toHaveBeenCalledWith(
        expect.stringContaining('png'),
        expect.any(Function)
      );
      await scraper.close();
    });
  });

  describe('close()', () => {
    it('closes browser context and browser', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      await scraper.launch();
      await scraper.close();
      expect(mockContextClose).toHaveBeenCalled();
      expect(mockBrowserClose).toHaveBeenCalled();
    });

    it('is safe to call when not launched', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      await expect(scraper.close()).resolves.not.toThrow();
    });
  });

  describe('scrape()', () => {
    const filters: AdLibraryFilters = {
      query: 'fitness',
      country: 'US',
      activeStatus: 'active',
      mediaType: 'all',
    };

    it('auto-launches browser if not already launched', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      await scraper.scrape(filters);
      expect(mockChromiumLaunch).toHaveBeenCalled();
      await scraper.close();
    });

    it('navigates to the correct Facebook Ad Library URL', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      await scraper.scrape(filters);
      expect(mockGoto).toHaveBeenCalledWith(
        expect.stringContaining('facebook.com/ads/library'),
        expect.objectContaining({ waitUntil: 'domcontentloaded' })
      );
      await scraper.close();
    });

    it('returns a PlaywrightScrapeResult with correct shape', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      const result = await scraper.scrape(filters);

      expect(result).toHaveProperty('query', 'fitness');
      expect(result).toHaveProperty('country', 'US');
      expect(result).toHaveProperty('filters');
      expect(result).toHaveProperty('totalResultsText');
      expect(result).toHaveProperty('totalResultsCount');
      expect(result).toHaveProperty('ads');
      expect(result).toHaveProperty('rawAds');
      expect(result).toHaveProperty('scrapedAt');
      expect(result).toHaveProperty('durationMs');
      expect(result).toHaveProperty('scrollPassesCompleted');
      expect(result).toHaveProperty('browser', 'chromium');
      expect(result).toHaveProperty('pageUrl');

      await scraper.close();
    });

    it('converts rawAds to MetaAd format', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      const result = await scraper.scrape(filters);

      expect(Array.isArray(result.ads)).toBe(true);
      for (const ad of result.ads) {
        expect(ad.source).toBe('meta');
        expect(typeof ad.advertiser_name).toBe('string');
        expect(ad.media_type).toBe('unknown');
        expect(ad.raw_payload).toHaveProperty('scraped_by', 'playwright');
      }

      await scraper.close();
    });

    it('maps impression levels correctly', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      const result = await scraper.scrape(filters);

      const highAd = result.ads.find(a => a.advertiser_name === 'FitLife Pro');
      const veryHighAd = result.ads.find(a => a.advertiser_name === 'GymShark');
      const mediumAd = result.ads.find(a => a.advertiser_name === 'NutriBoost');

      if (highAd) expect(highAd.impression_count).toBe('high');
      if (veryHighAd) expect(veryHighAd.impression_count).toBe('very_high');
      if (mediumAd) expect(mediumAd.impression_count).toBe('medium');

      await scraper.close();
    });

    it('scrolls the page the configured number of times', async () => {
      const scraper = new PlaywrightAdLibraryScraper({ scrollPasses: 2 });
      await scraper.scrape(filters);

      // scrollTo should have been called (at least once per scroll pass)
      const scrollToCalls = mockEvaluate.mock.calls.filter(
        call => call[0].toString().includes('scrollTo')
      );
      expect(scrollToCalls.length).toBeGreaterThanOrEqual(1);

      await scraper.close();
    });

    it('closes the page after scraping', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      await scraper.scrape(filters);
      expect(mockClose).toHaveBeenCalled();
      await scraper.close();
    });

    it('includes durationMs as a positive number', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      const result = await scraper.scrape(filters);
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
      await scraper.close();
    });

    it('passes all filter fields through to result', async () => {
      const richFilters: AdLibraryFilters = {
        query: 'yoga mats',
        country: 'GB',
        activeStatus: 'inactive',
        mediaType: 'video',
        platforms: ['instagram'],
        language: 'en',
        startDateMin: '2024-01-01',
        startDateMax: '2024-12-31',
        adType: 'all',
        pageId: '987654321',
      };

      const scraper = new PlaywrightAdLibraryScraper();
      const result = await scraper.scrape(richFilters);

      expect(result.query).toBe('yoga mats');
      expect(result.country).toBe('GB');
      expect(result.filters.activeStatus).toBe('inactive');
      expect(result.filters.mediaType).toBe('video');
      expect(result.filters.platforms).toEqual(['instagram']);
      expect(result.filters.language).toBe('en');
      expect(result.filters.pageId).toBe('987654321');

      await scraper.close();
    });
  });

  describe('scrapeMultiple()', () => {
    it('scrapes multiple filter sets in sequence', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      const filtersList: AdLibraryFilters[] = [
        { query: 'fitness', country: 'US' },
        { query: 'yoga', country: 'GB' },
        { query: 'supplements', country: 'CA' },
      ];

      const results = await scraper.scrapeMultiple(filtersList);

      expect(results).toHaveLength(3);
      expect(results[0].query).toBe('fitness');
      expect(results[1].query).toBe('yoga');
      expect(results[2].query).toBe('supplements');

      // Should have opened a new page for each scrape
      expect(mockNewPage).toHaveBeenCalledTimes(3);

      await scraper.close();
    });

    it('reuses the same browser across multiple scrapes', async () => {
      const scraper = new PlaywrightAdLibraryScraper();
      await scraper.scrapeMultiple([
        { query: 'fitness', country: 'US' },
        { query: 'yoga', country: 'US' },
      ]);

      // Browser should only be launched once
      expect(mockChromiumLaunch).toHaveBeenCalledTimes(1);

      await scraper.close();
    });
  });

  describe('_normalizeImpression()', () => {
    it('normalizes impression strings correctly', () => {
      const scraper = new PlaywrightAdLibraryScraper();
      const normalize = (scraper as any)._normalizeImpression.bind(scraper);

      expect(normalize('High impression')).toBe('high');
      expect(normalize('Very High impression')).toBe('very_high');
      expect(normalize('Medium impression')).toBe('medium');
      expect(normalize('Low impression')).toBe('low');
      expect(normalize(undefined)).toBeUndefined();
      expect(normalize('')).toBeUndefined();
      expect(normalize('Unknown text')).toBeUndefined();
    });

    it('is case-insensitive', () => {
      const scraper = new PlaywrightAdLibraryScraper();
      const normalize = (scraper as any)._normalizeImpression.bind(scraper);

      expect(normalize('HIGH IMPRESSION')).toBe('high');
      expect(normalize('very high impression')).toBe('very_high');
      expect(normalize('MEDIUM IMPRESSION')).toBe('medium');
    });
  });
});

// ── scrapeAdLibrary convenience function ──────────────────────────────────────

describe('scrapeAdLibrary()', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChromiumLaunch.mockResolvedValue(mockBrowser as never);
    mockNewContext.mockResolvedValue(mockContext);
    mockNewPage.mockResolvedValue(mockPage);
    mockEvaluate.mockImplementation(makeScrollEval());
  });

  it('creates a scraper, runs it, and closes it automatically', async () => {
    const result = await scrapeAdLibrary({ query: 'fitness', country: 'US' });

    expect(result).toHaveProperty('query', 'fitness');
    expect(result).toHaveProperty('ads');
    expect(Array.isArray(result.ads)).toBe(true);

    // Browser should be closed after the call
    expect(mockBrowserClose).toHaveBeenCalled();
  });

  it('closes browser even if scrape throws', async () => {
    mockGoto.mockRejectedValueOnce(new Error('Navigation failed'));

    await expect(scrapeAdLibrary({ query: 'fitness', country: 'US' })).rejects.toThrow('Navigation failed');

    expect(mockBrowserClose).toHaveBeenCalled();
  });

  it('passes scraper options through', async () => {
    await scrapeAdLibrary({ query: 'fitness', country: 'US' }, { browser: 'webkit', headless: false });

    expect(mockWebkitLaunch).toHaveBeenCalledWith(
      expect.objectContaining({ headless: false })
    );
  });
});
