/**
 * Facebook Ads API Endpoint Tests
 *
 * Tests the GET /api/v1/facebook-ads and POST /api/v1/facebook-ads endpoints
 * @jest-environment node
 */

import { GET, POST, OPTIONS } from '@/app/api/v1/facebook-ads/route';
import { NextRequest } from 'next/server';

// Mock auth + api-keys
jest.mock('@/lib/api-auth', () => ({
  authenticateAPIRequest: jest.fn(),
  addRateLimitHeaders: jest.fn((res) => res),
  logAPIRequest: jest.fn(),
}));

jest.mock('@/lib/collectors/meta', () => ({
  collectMetaAds: jest.fn(),
}));

jest.mock('@/lib/collectors/ad-library-scraper', () => ({
  buildAdLibraryUrl: jest.fn(() => 'https://www.facebook.com/ads/library/?q=test'),
  parseScrapedData: jest.fn(() => [
    {
      libraryId: '123456',
      advertiserName: 'Test Advertiser',
      creativeText: 'Buy our amazing product today!',
      startDate: 'January 1, 2024',
      platforms: ['facebook'],
    },
  ]),
  convertToMetaAds: jest.fn(() => [
    {
      source: 'meta',
      advertiser_name: 'Test Advertiser',
      creative_text: 'Buy our amazing product today!',
      first_seen: 'January 1, 2024',
      is_active: true,
      media_type: 'unknown',
      raw_payload: { library_id: '123456', platforms: ['facebook'], scraped: true },
    },
  ]),
  AD_LIBRARY_COUNTRIES: [
    { code: 'US', name: 'United States' },
    { code: 'GB', name: 'United Kingdom' },
  ],
  AD_LIBRARY_LANGUAGES: [
    { code: 'en', name: 'English' },
    { code: 'es', name: 'Spanish' },
  ],
}));

import { authenticateAPIRequest } from '@/lib/api-auth';
import { collectMetaAds } from '@/lib/collectors/meta';

const mockAuth = authenticateAPIRequest as jest.MockedFunction<typeof authenticateAPIRequest>;
const mockCollect = collectMetaAds as jest.MockedFunction<typeof collectMetaAds>;

const AUTH_SUCCESS = {
  success: true as const,
  context: { userId: 'user-123', apiKeyId: 'key-456', rateLimit: 100 },
};

describe('GET /api/v1/facebook-ads', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue(AUTH_SUCCESS);
  });

  it('returns 401 without Authorization header', async () => {
    mockAuth.mockResolvedValue({
      success: false,
      response: new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }) as never,
    });

    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads?q=fitness');
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it('returns 400 when neither q nor pageId is provided', async () => {
    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads');
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toMatch(/required/i);
    expect(data.availableFilters).toBeDefined();
  });

  it('returns url_only response with adLibraryUrl and extractionScript', async () => {
    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads?q=fitness&country=US');
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.mode).toBe('url_only');
    expect(data.adLibraryUrl).toBeDefined();
    expect(data.extractionScript).toBeDefined();
    expect(data.safariAutomationScript).toBeDefined();
    expect(data.instructions).toBeInstanceOf(Array);
    expect(data.filters.query).toBe('fitness');
    expect(data.filters.country).toBe('US');
  });

  it('includes all filter fields in response', async () => {
    const req = new NextRequest(
      'http://localhost:3001/api/v1/facebook-ads?q=shoes&country=GB&status=inactive&media=video&platforms=instagram&language=en&adType=all'
    );
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.filters.country).toBe('GB');
    expect(data.filters.status).toBe('inactive');
    expect(data.filters.media).toBe('video');
    expect(data.filters.language).toBe('en');
  });

  it('accepts pageId without q parameter', async () => {
    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads?pageId=123456789');
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.filters.pageId).toBe('123456789');
  });

  it('returns live ads when mode=live', async () => {
    mockCollect.mockResolvedValue([
      {
        source: 'meta',
        advertiser_name: 'Live Advertiser',
        creative_text: 'Live ad creative',
        media_type: 'image',
        is_active: true,
      },
    ]);

    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads?q=fitness&mode=live');
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.mode).toBe('live');
    expect(data.ads).toHaveLength(1);
    expect(data.ads[0].advertiser_name).toBe('Live Advertiser');
    expect(mockCollect).toHaveBeenCalledWith('fitness', [], 'US', {
      filterLowImpressions: false,
      minRunDays: 0,
    });
  });

  it('handles live mode Meta API errors gracefully', async () => {
    mockCollect.mockRejectedValue(new Error('Meta API unavailable'));

    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads?q=fitness&mode=live');
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(502);
    expect(data.error).toBe('Meta API unavailable');
  });

  it('returns CORS headers on all responses', async () => {
    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads?q=test');
    const res = await GET(req);

    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('GET');
  });

  it('extractionScript contains the search query', async () => {
    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads?q=yoga+mats&country=CA');
    const res = await GET(req);
    const data = await res.json();

    expect(data.extractionScript).toContain('yoga mats');
    expect(data.extractionScript).toContain('CA');
  });

  it('safariAutomationScript contains the API base URL', async () => {
    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads?q=fitness');
    const res = await GET(req);
    const data = await res.json();

    expect(data.safariAutomationScript).toContain('localhost:3001');
    expect(data.safariAutomationScript).toContain('AppleScript');
    expect(data.safariAutomationScript).toContain('YOUR_API_KEY_HERE');
  });
});

describe('POST /api/v1/facebook-ads', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue(AUTH_SUCCESS);
  });

  it('returns 401 without valid API key', async () => {
    mockAuth.mockResolvedValue({
      success: false,
      response: new Response(JSON.stringify({ error: 'Invalid API key' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }) as never,
    });

    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads', {
      method: 'POST',
      body: JSON.stringify({ rawData: {} }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('returns 400 when rawData is missing', async () => {
    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toMatch(/rawData/i);
  });

  it('parses and returns structured ads from rawData', async () => {
    const rawData = {
      query: 'fitness',
      country: 'US',
      totalResults: '42',
      libraryIds: ['Library ID: 111', 'Library ID: 222'],
      startDates: ['Started running on January 1, 2024'],
      advertisers: ['FitBrand'],
      sampleAdCopy: ['Get fit fast with our proven system!'],
      scrapedAt: '2024-01-15T00:00:00Z',
    };

    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads', {
      method: 'POST',
      body: JSON.stringify({ rawData }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.query).toBe('fitness');
    expect(data.country).toBe('US');
    expect(data.totalResults).toBe(42);
    expect(data.adsExtracted).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(data.ads)).toBe(true);
    expect(data.scrapedAt).toBe('2024-01-15T00:00:00Z');
  });

  it('returns CORS headers on POST responses', async () => {
    const req = new NextRequest('http://localhost:3001/api/v1/facebook-ads', {
      method: 'POST',
      body: JSON.stringify({ rawData: { query: 'test', totalResults: '0', libraryIds: [], startDates: [], advertisers: [], sampleAdCopy: [] } }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req);

    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });
});

describe('OPTIONS /api/v1/facebook-ads', () => {
  it('returns 204 with CORS preflight headers', async () => {
    const res = await OPTIONS();

    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('GET');
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
  });
});
