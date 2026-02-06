/**
 * Unit tests for brand queries
 * Tests that brand data is fetched from Supabase without mock data
 */

import { fetchBrandById, fetchBrandAds, fetchBrandGaps } from '@/lib/queries/brands';

// Mock Supabase client
const mockSupabase = {
  from: jest.fn(),
};

describe('Brand Queries', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('fetchBrandById', () => {
    it('should fetch brand data by advertiser name pattern', async () => {
      const mockSelect = jest.fn().mockReturnThis();
      const mockIn = jest.fn().mockReturnThis();
      const mockIlike = jest.fn().mockReturnThis();
      const mockLimit = jest.fn().mockResolvedValue({
        data: [{ advertiser_name: 'Test Brand' }],
        error: null,
      });

      mockSupabase.from.mockReturnValue({
        select: mockSelect,
      });
      mockSelect.mockReturnValue({
        in: mockIn,
      });
      mockIn.mockReturnValue({
        ilike: mockIlike,
      });
      mockIlike.mockReturnValue({
        limit: mockLimit,
      });

      const result = await fetchBrandById(mockSupabase as any, ['run-1'], 'test-brand');

      expect(mockSupabase.from).toHaveBeenCalledWith('ad_creatives');
      expect(mockSelect).toHaveBeenCalledWith('advertiser_name');
      expect(mockIn).toHaveBeenCalledWith('run_id', ['run-1']);
      expect(mockIlike).toHaveBeenCalledWith('advertiser_name', '%test brand%');
      expect(result).toBe('Test Brand');
    });

    it('should return null when no brand found', async () => {
      const mockSelect = jest.fn().mockReturnThis();
      const mockIn = jest.fn().mockReturnThis();
      const mockIlike = jest.fn().mockReturnThis();
      const mockLimit = jest.fn().mockResolvedValue({
        data: [],
        error: null,
      });

      mockSupabase.from.mockReturnValue({
        select: mockSelect,
      });
      mockSelect.mockReturnValue({
        in: mockIn,
      });
      mockIn.mockReturnValue({
        ilike: mockIlike,
      });
      mockIlike.mockReturnValue({
        limit: mockLimit,
      });

      const result = await fetchBrandById(mockSupabase as any, ['run-1'], 'nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('fetchBrandAds', () => {
    it('should fetch and transform ad creatives for a brand', async () => {
      const mockAd = {
        id: 'ad-1',
        source: 'meta',
        advertiser_name: 'Test Brand',
        creative_text: 'Buy now!',
        headline: 'Great Deal',
        description: 'Amazing product',
        cta: 'Shop Now',
        landing_url: 'https://example.com',
        first_seen: '2024-01-01T00:00:00Z',
        last_seen: '2024-01-10T00:00:00Z',
        is_active: true,
        media_type: 'image',
      };

      const mockSelect = jest.fn().mockReturnThis();
      const mockIn = jest.fn().mockReturnThis();
      const mockIlike = jest.fn().mockReturnThis();
      const mockOrder = jest.fn().mockResolvedValue({
        data: [mockAd],
        error: null,
      });

      mockSupabase.from.mockReturnValue({
        select: mockSelect,
      });
      mockSelect.mockReturnValue({
        in: mockIn,
      });
      mockIn.mockReturnValue({
        ilike: mockIlike,
      });
      mockIlike.mockReturnValue({
        order: mockOrder,
      });

      const result = await fetchBrandAds(mockSupabase as any, ['run-1'], 'test-brand');

      expect(mockSupabase.from).toHaveBeenCalledWith('ad_creatives');
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 'ad-1',
        source: 'meta',
        advertiserName: 'Test Brand',
        creativeText: 'Buy now!',
        headline: 'Great Deal',
        isActive: true,
      });
      expect(result[0].daysRunning).toBeGreaterThan(0);
    });

    it('should return empty array when no ads found', async () => {
      const mockSelect = jest.fn().mockReturnThis();
      const mockIn = jest.fn().mockReturnThis();
      const mockIlike = jest.fn().mockReturnThis();
      const mockOrder = jest.fn().mockResolvedValue({
        data: [],
        error: null,
      });

      mockSupabase.from.mockReturnValue({
        select: mockSelect,
      });
      mockSelect.mockReturnValue({
        in: mockIn,
      });
      mockIn.mockReturnValue({
        ilike: mockIlike,
      });
      mockIlike.mockReturnValue({
        order: mockOrder,
      });

      const result = await fetchBrandAds(mockSupabase as any, ['run-1'], 'nonexistent');

      expect(result).toEqual([]);
    });
  });

  describe('fetchBrandGaps', () => {
    it('should fetch and transform gap opportunities', async () => {
      const mockGap = {
        id: 'gap-1',
        run_id: 'run-1',
        gap_type: 'product',
        title: 'Feature Gap',
        problem: 'Users need X',
        evidence_ads: ['ad-1'],
        evidence_reddit: ['post-1'],
        recommendation: 'Build X',
        opportunity_score: 85,
        confidence: 0.9,
      };

      const mockSelect = jest.fn().mockReturnThis();
      const mockIn = jest.fn().mockReturnThis();
      const mockOrder = jest.fn().mockReturnThis();
      const mockLimit = jest.fn().mockResolvedValue({
        data: [mockGap],
        error: null,
      });

      mockSupabase.from.mockReturnValue({
        select: mockSelect,
      });
      mockSelect.mockReturnValue({
        in: mockIn,
      });
      mockIn.mockReturnValue({
        order: mockOrder,
      });
      mockOrder.mockReturnValue({
        limit: mockLimit,
      });

      const result = await fetchBrandGaps(mockSupabase as any, ['run-1'], 5);

      expect(mockSupabase.from).toHaveBeenCalledWith('gap_opportunities');
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 'gap-1',
        runId: 'run-1',
        gapType: 'product',
        title: 'Feature Gap',
        opportunityScore: 85,
        confidence: 0.9,
      });
    });
  });
});
