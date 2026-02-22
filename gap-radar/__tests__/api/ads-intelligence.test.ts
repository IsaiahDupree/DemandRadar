/**
 * Tests for Ad Intelligence API endpoints:
 *   GET /api/ads/winners
 *   GET /api/ads/trends
 *   GET /api/ads/advertisers
 *   GET /api/ads/sessions
 *   POST /api/ads/rescore
 *
 * These mock the Supabase service client to test query construction and response shape.
 */

// Mock the Supabase service client
const mockSelect = jest.fn();
const mockInsert = jest.fn();
const mockUpdate = jest.fn();
const mockUpsert = jest.fn();
const mockEq = jest.fn();
const mockGte = jest.fn();
const mockLte = jest.fn();
const mockIlike = jest.fn();
const mockOr = jest.fn();
const mockContains = jest.fn();
const mockOrder = jest.fn();
const mockRange = jest.fn();
const mockSingle = jest.fn();

function createChainMock(finalData: any[] = [], finalCount: number = 0) {
  const chain: any = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    gte: jest.fn().mockReturnThis(),
    lte: jest.fn().mockReturnThis(),
    ilike: jest.fn().mockReturnThis(),
    or: jest.fn().mockReturnThis(),
    contains: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    range: jest.fn().mockResolvedValue({ data: finalData, error: null, count: finalCount }),
    update: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue({ data: finalData[0] || null, error: null }),
  };
  return chain;
}

const mockFrom = jest.fn();
jest.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => ({ from: mockFrom }),
}));

// Need to mock next/server for NextRequest
jest.mock('next/server', () => {
  class MockNextRequest {
    nextUrl: URL;
    method: string;
    _body: any;
    constructor(url: string, init?: any) {
      this.nextUrl = new URL(url, 'http://localhost:3000');
      this.method = init?.method || 'GET';
      this._body = init?.body ? JSON.parse(init.body) : null;
    }
    async json() { return this._body; }
  }
  return {
    NextRequest: MockNextRequest,
    NextResponse: {
      json: (body: any, init?: any) => ({
        status: init?.status || 200,
        json: async () => body,
        _body: body,
      }),
    },
  };
});

import { NextRequest } from 'next/server';

describe('Ad Intelligence API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ── GET /api/ads/winners ───────────────────────────────────────

  describe('GET /api/ads/winners', () => {
    let handler: typeof import('@/app/api/ads/winners/route').GET;

    beforeAll(async () => {
      handler = (await import('@/app/api/ads/winners/route')).GET;
    });

    it('returns ads sorted by win_score with default params', async () => {
      const mockAds = [
        { id: '1', advertiser_name: 'Brand A', win_score: 85, run_phase: 'winner' },
        { id: '2', advertiser_name: 'Brand B', win_score: 60, run_phase: 'promising' },
      ];
      mockFrom.mockReturnValue(createChainMock(mockAds, 2));

      const req = new NextRequest('http://localhost:3000/api/ads/winners') as any;
      const res = await handler(req);
      const body = res._body;

      expect(body.ads).toHaveLength(2);
      expect(body.total).toBe(2);
      expect(body.limit).toBe(50);
      expect(body.offset).toBe(0);
      expect(mockFrom).toHaveBeenCalledWith('ad_creatives');
    });

    it('applies minScore filter', async () => {
      const chain = createChainMock([], 0);
      mockFrom.mockReturnValue(chain);

      const req = new NextRequest('http://localhost:3000/api/ads/winners?minScore=70') as any;
      await handler(req);

      expect(chain.gte).toHaveBeenCalledWith('win_score', 70);
    });

    it('applies runPhase filter', async () => {
      const chain = createChainMock([], 0);
      mockFrom.mockReturnValue(chain);

      const req = new NextRequest('http://localhost:3000/api/ads/winners?runPhase=evergreen') as any;
      await handler(req);

      expect(chain.eq).toHaveBeenCalledWith('run_phase', 'evergreen');
    });

    it('applies advertiser filter with partial match', async () => {
      const chain = createChainMock([], 0);
      mockFrom.mockReturnValue(chain);

      const req = new NextRequest('http://localhost:3000/api/ads/winners?advertiser=Nike') as any;
      await handler(req);

      expect(chain.ilike).toHaveBeenCalledWith('advertiser_name', '%Nike%');
    });

    it('respects limit and offset', async () => {
      const chain = createChainMock([], 0);
      mockFrom.mockReturnValue(chain);

      const req = new NextRequest('http://localhost:3000/api/ads/winners?limit=10&offset=20') as any;
      await handler(req);

      expect(chain.range).toHaveBeenCalledWith(20, 29);
    });

    it('caps limit at 200', async () => {
      const chain = createChainMock([], 0);
      mockFrom.mockReturnValue(chain);

      const req = new NextRequest('http://localhost:3000/api/ads/winners?limit=999') as any;
      await handler(req);

      expect(chain.range).toHaveBeenCalledWith(0, 199);
    });
  });

  // ── GET /api/ads/trends ────────────────────────────────────────

  describe('GET /api/ads/trends', () => {
    let handler: typeof import('@/app/api/ads/trends/route').GET;

    beforeAll(async () => {
      handler = (await import('@/app/api/ads/trends/route')).GET;
    });

    it('returns trend snapshots sorted by date', async () => {
      const mockTrends = [
        { niche_query: 'ai tools', snapshot_date: '2026-02-22', trend_score: 75, trend_phase: 'growing' },
        { niche_query: 'fitness', snapshot_date: '2026-02-22', trend_score: 50, trend_phase: 'mature' },
      ];
      mockFrom.mockReturnValue(createChainMock(mockTrends, 2));

      const req = new NextRequest('http://localhost:3000/api/ads/trends') as any;
      const res = await handler(req);
      const body = res._body;

      expect(body.trends).toHaveLength(2);
      expect(body.total).toBe(2);
      expect(mockFrom).toHaveBeenCalledWith('niche_trends');
    });

    it('filters by phase', async () => {
      const chain = createChainMock([], 0);
      mockFrom.mockReturnValue(chain);

      const req = new NextRequest('http://localhost:3000/api/ads/trends?phase=emerging') as any;
      await handler(req);

      expect(chain.eq).toHaveBeenCalledWith('trend_phase', 'emerging');
    });

    it('filters by date range', async () => {
      const chain = createChainMock([], 0);
      mockFrom.mockReturnValue(chain);

      const req = new NextRequest('http://localhost:3000/api/ads/trends?dateFrom=2026-01-01&dateTo=2026-02-22') as any;
      await handler(req);

      expect(chain.gte).toHaveBeenCalledWith('snapshot_date', '2026-01-01');
      expect(chain.lte).toHaveBeenCalledWith('snapshot_date', '2026-02-22');
    });

    it('returns history with deltas when history=true', async () => {
      const mockHistory = [
        { niche_query: 'ai tools', snapshot_date: '2026-02-22', trend_score: 75, active_advertisers: 35, total_active_ads: 200, avg_run_days: 18 },
        { niche_query: 'ai tools', snapshot_date: '2026-02-15', trend_score: 60, active_advertisers: 20, total_active_ads: 100, avg_run_days: 15 },
      ];
      mockFrom.mockReturnValue(createChainMock(mockHistory, 2));

      const req = new NextRequest('http://localhost:3000/api/ads/trends?niche=ai+tools&history=true') as any;
      const res = await handler(req);
      const body = res._body;

      expect(body.trends).toHaveLength(2);
      expect(body.trends[0].delta).toEqual({
        advertiserChange: 15,
        adCountChange: 100,
        scoreChange: 15,
        avgRunDaysChange: 3,
      });
      expect(body.trends[1].delta).toBeNull(); // oldest has no delta
    });
  });

  // ── GET /api/ads/advertisers ───────────────────────────────────

  describe('GET /api/ads/advertisers', () => {
    let handler: typeof import('@/app/api/ads/advertisers/route').GET;

    beforeAll(async () => {
      handler = (await import('@/app/api/ads/advertisers/route')).GET;
    });

    it('returns advertiser profiles sorted by active count', async () => {
      const mockAdvertisers = [
        { name: 'Top Brand', active_ads_count: 50, total_ads_seen: 120 },
        { name: 'Mid Brand', active_ads_count: 20, total_ads_seen: 45 },
      ];
      mockFrom.mockReturnValue(createChainMock(mockAdvertisers, 2));

      const req = new NextRequest('http://localhost:3000/api/ads/advertisers') as any;
      const res = await handler(req);
      const body = res._body;

      expect(body.advertisers).toHaveLength(2);
      expect(body.total).toBe(2);
      expect(mockFrom).toHaveBeenCalledWith('advertiser_profiles');
    });

    it('filters by name', async () => {
      const chain = createChainMock([], 0);
      mockFrom.mockReturnValue(chain);

      const req = new NextRequest('http://localhost:3000/api/ads/advertisers?name=Nike') as any;
      await handler(req);

      expect(chain.ilike).toHaveBeenCalledWith('name', '%Nike%');
    });
  });

  // ── GET /api/ads/sessions ──────────────────────────────────────

  describe('GET /api/ads/sessions', () => {
    let handler: typeof import('@/app/api/ads/sessions/route').GET;

    beforeAll(async () => {
      handler = (await import('@/app/api/ads/sessions/route')).GET;
    });

    it('returns scrape sessions sorted by date', async () => {
      const mockSessions = [
        { id: 's1', query: 'fitness', ads_extracted: 50, ads_new: 45, created_at: '2026-02-22T10:00:00Z' },
        { id: 's2', query: 'skincare', ads_extracted: 30, ads_new: 28, created_at: '2026-02-21T10:00:00Z' },
      ];
      mockFrom.mockReturnValue(createChainMock(mockSessions, 2));

      const req = new NextRequest('http://localhost:3000/api/ads/sessions') as any;
      const res = await handler(req);
      const body = res._body;

      expect(body.sessions).toHaveLength(2);
      expect(body.total).toBe(2);
      expect(mockFrom).toHaveBeenCalledWith('ad_scrape_sessions');
    });

    it('filters by scraped_by', async () => {
      const chain = createChainMock([], 0);
      mockFrom.mockReturnValue(chain);

      const req = new NextRequest('http://localhost:3000/api/ads/sessions?scrapedBy=safari') as any;
      await handler(req);

      expect(chain.eq).toHaveBeenCalledWith('scraped_by', 'safari');
    });
  });

  // ── POST /api/ads/rescore ──────────────────────────────────────

  describe('POST /api/ads/rescore', () => {
    let handler: typeof import('@/app/api/ads/rescore/route').POST;

    beforeAll(async () => {
      handler = (await import('@/app/api/ads/rescore/route')).POST;
    });

    it('rescores ads in batches (dry run)', async () => {
      const mockRecords = [
        { id: 'a1', first_seen: '2026-01-01T00:00:00Z', is_active: true, media_type: 'video', cta: 'Shop Now', landing_url: 'https://example.com', headline: 'Test', has_multiple_versions: true, shared_creative_count: 3, platform_count: 2 },
        { id: 'a2', first_seen: null, is_active: false, media_type: null, cta: null, landing_url: null, headline: null, has_multiple_versions: false, shared_creative_count: 0, platform_count: 1 },
      ];

      const chain = createChainMock(mockRecords, 2);
      // After first batch returns 2 records, second batch returns empty
      let callCount = 0;
      chain.range = jest.fn().mockImplementation(() => {
        callCount++;
        if (callCount === 1) return Promise.resolve({ data: mockRecords, error: null });
        return Promise.resolve({ data: [], error: null });
      });
      mockFrom.mockReturnValue(chain);

      const req = new NextRequest('http://localhost:3000/api/ads/rescore?dryRun=true', {
        method: 'POST',
        body: JSON.stringify({}),
      }) as any;
      const res = await handler(req);
      const body = res._body;

      expect(body.success).toBe(true);
      expect(body.dryRun).toBe(true);
      expect(body.totalProcessed).toBe(2);
    });
  });
});
