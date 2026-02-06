/**
 * Unit tests for idea queries
 * Tests that concept ideas and app store data are fetched from Supabase without mock data
 */

import { fetchConceptIdeas, fetchAppStoreResults } from '@/lib/queries/ideas';

// Mock Supabase client
const mockSupabase = {
  from: jest.fn(),
};

describe('Idea Queries', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('fetchConceptIdeas', () => {
    it('should fetch and transform concept ideas', async () => {
      const mockIdea = {
        id: 'idea-1',
        run_id: 'run-1',
        name: 'AI-Powered Calendar',
        one_liner: 'Smart scheduling assistant',
        platform_recommendation: 'web',
        platform_reasoning: 'Best for desktop users',
        industry: 'productivity',
        icp: 'Busy professionals',
        business_model: 'b2b',
        gap_thesis: 'Existing calendars lack AI',
        mvp_spec: {
          must_haves: ['AI scheduling', 'Calendar sync'],
          non_goals: ['Mobile app'],
          differentiator: 'AI-first approach',
          pricing_model: 'Subscription',
          success_criteria: ['100 users', '80% retention'],
        },
        cpc_low: 2.5,
        cpc_expected: 5.0,
        cpc_high: 8.0,
        cac_low: 50,
        cac_expected: 100,
        cac_high: 150,
        tam_low: 1000000,
        tam_expected: 5000000,
        tam_high: 10000000,
        implementation_difficulty: 60,
        human_touch_level: 'low',
        autonomous_suitability: 'high',
        build_difficulty: 50,
        distribution_difficulty: 40,
        opportunity_score: 85,
        confidence: 0.9,
      };

      const mockSelect = jest.fn().mockReturnThis();
      const mockEq = jest.fn().mockReturnThis();
      const mockOrder = jest.fn().mockResolvedValue({
        data: [mockIdea],
        error: null,
      });

      mockSupabase.from.mockReturnValue({
        select: mockSelect,
      });
      mockSelect.mockReturnValue({
        eq: mockEq,
      });
      mockEq.mockReturnValue({
        order: mockOrder,
      });

      const result = await fetchConceptIdeas(mockSupabase as any, 'run-1');

      expect(mockSupabase.from).toHaveBeenCalledWith('concept_ideas');
      expect(mockSelect).toHaveBeenCalledWith('*');
      expect(mockEq).toHaveBeenCalledWith('run_id', 'run-1');
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 'idea-1',
        runId: 'run-1',
        name: 'AI-Powered Calendar',
        oneLiner: 'Smart scheduling assistant',
        platformRecommendation: 'web',
        businessModel: 'b2b',
      });
      expect(result[0].metrics).toMatchObject({
        cpcExpected: 5.0,
        cacExpected: 100,
        opportunityScore: 85,
        confidence: 0.9,
      });
    });

    it('should return empty array when no ideas found', async () => {
      const mockSelect = jest.fn().mockReturnThis();
      const mockEq = jest.fn().mockReturnThis();
      const mockOrder = jest.fn().mockResolvedValue({
        data: [],
        error: null,
      });

      mockSupabase.from.mockReturnValue({
        select: mockSelect,
      });
      mockSelect.mockReturnValue({
        eq: mockEq,
      });
      mockEq.mockReturnValue({
        order: mockOrder,
      });

      const result = await fetchConceptIdeas(mockSupabase as any, 'nonexistent');

      expect(result).toEqual([]);
    });
  });

  describe('fetchAppStoreResults', () => {
    it('should fetch and transform app store results', async () => {
      const mockApp = {
        id: 'app-1',
        run_id: 'run-1',
        platform: 'ios',
        app_name: 'Test App',
        app_id: 'com.test.app',
        developer: 'Test Dev',
        rating: 4.5,
        review_count: 1000,
        description: 'A great app',
        category: 'Productivity',
        price: 'Free',
      };

      const mockSelect = jest.fn().mockReturnThis();
      const mockEq = jest.fn().mockReturnThis();
      const mockOrder = jest.fn().mockResolvedValue({
        data: [mockApp],
        error: null,
      });

      mockSupabase.from.mockReturnValue({
        select: mockSelect,
      });
      mockSelect.mockReturnValue({
        eq: mockEq,
      });
      mockEq.mockReturnValue({
        order: mockOrder,
      });

      const result = await fetchAppStoreResults(mockSupabase as any, 'run-1');

      expect(mockSupabase.from).toHaveBeenCalledWith('app_store_results');
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 'app-1',
        runId: 'run-1',
        platform: 'ios',
        appName: 'Test App',
        appId: 'com.test.app',
        developer: 'Test Dev',
        rating: 4.5,
        reviewCount: 1000,
      });
    });

    it('should filter by platform when provided', async () => {
      const mockApp = {
        id: 'app-1',
        run_id: 'run-1',
        platform: 'android',
        app_name: 'Test App',
        app_id: 'com.test.app',
        developer: 'Test Dev',
        rating: 4.5,
        review_count: 1000,
        description: 'A great app',
        category: 'Productivity',
        price: 'Free',
      };

      const mockSelect = jest.fn().mockReturnThis();
      const mockEq1 = jest.fn().mockReturnThis();
      const mockEq2 = jest.fn().mockReturnThis();
      const mockOrder = jest.fn().mockResolvedValue({
        data: [mockApp],
        error: null,
      });

      mockSupabase.from.mockReturnValue({
        select: mockSelect,
      });
      mockSelect.mockReturnValue({
        eq: mockEq1,
      });
      mockEq1.mockReturnValue({
        eq: mockEq2,
      });
      mockEq2.mockReturnValue({
        order: mockOrder,
      });

      const result = await fetchAppStoreResults(mockSupabase as any, 'run-1', 'android');

      expect(mockEq1).toHaveBeenCalledWith('run_id', 'run-1');
      expect(mockEq2).toHaveBeenCalledWith('platform', 'android');
      expect(result[0].platform).toBe('android');
    });
  });
});
