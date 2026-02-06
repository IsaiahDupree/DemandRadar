/**
 * Unit tests for run queries
 * Tests that run data is fetched from Supabase without mock data
 */

import { fetchAllRuns, fetchCompletedRuns, fetchRunsByIds } from '@/lib/queries/runs';

// Mock Supabase client
const mockSupabase = {
  from: jest.fn(),
};

describe('Run Queries', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('fetchAllRuns', () => {
    it('should fetch all runs for a project', async () => {
      const mockRun = {
        id: 'run-1',
        project_id: 'proj-1',
        niche_query: 'productivity tools',
        seed_terms: ['calendar', 'scheduling'],
        competitors: ['Calendly'],
        geo: 'US',
        status: 'complete',
        started_at: '2024-01-01T00:00:00Z',
        finished_at: '2024-01-01T01:00:00Z',
        error: null,
        saturation_score: 75,
        longevity_score: 80,
        dissatisfaction_score: 60,
        misalignment_score: 55,
        opportunity_score: 78,
        confidence_score: 0.85,
      };

      const mockSelect = jest.fn().mockReturnThis();
      const mockEq = jest.fn().mockReturnThis();
      const mockOrder = jest.fn().mockResolvedValue({
        data: [mockRun],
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

      const result = await fetchAllRuns(mockSupabase as any, 'proj-1');

      expect(mockSupabase.from).toHaveBeenCalledWith('runs');
      expect(mockSelect).toHaveBeenCalledWith('*');
      expect(mockEq).toHaveBeenCalledWith('project_id', 'proj-1');
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 'run-1',
        projectId: 'proj-1',
        nicheQuery: 'productivity tools',
        status: 'complete',
      });
      expect(result[0].scores).toMatchObject({
        saturation: 75,
        longevity: 80,
        dissatisfaction: 60,
        opportunity: 78,
        confidence: 0.85,
      });
    });

    it('should return empty array when no runs found', async () => {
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

      const result = await fetchAllRuns(mockSupabase as any, 'nonexistent');

      expect(result).toEqual([]);
    });
  });

  describe('fetchCompletedRuns', () => {
    it('should fetch only completed runs', async () => {
      const mockRun = {
        id: 'run-1',
        project_id: 'proj-1',
        niche_query: 'productivity tools',
        seed_terms: ['calendar', 'scheduling'],
        competitors: ['Calendly'],
        geo: 'US',
        status: 'complete',
        started_at: '2024-01-01T00:00:00Z',
        finished_at: '2024-01-01T01:00:00Z',
        error: null,
        saturation_score: 75,
        longevity_score: 80,
        dissatisfaction_score: 60,
        misalignment_score: 55,
        opportunity_score: 78,
        confidence_score: 0.85,
      };

      const mockSelect = jest.fn().mockReturnThis();
      const mockEq1 = jest.fn().mockReturnThis();
      const mockEq2 = jest.fn().mockReturnThis();
      const mockOrder = jest.fn().mockResolvedValue({
        data: [mockRun],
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

      const result = await fetchCompletedRuns(mockSupabase as any, 'proj-1');

      expect(mockSupabase.from).toHaveBeenCalledWith('runs');
      expect(mockEq1).toHaveBeenCalledWith('project_id', 'proj-1');
      expect(mockEq2).toHaveBeenCalledWith('status', 'complete');
      expect(result).toHaveLength(1);
      expect(result[0].status).toBe('complete');
    });
  });

  describe('fetchRunsByIds', () => {
    it('should fetch runs by specific IDs', async () => {
      const mockRun1 = {
        id: 'run-1',
        project_id: 'proj-1',
        niche_query: 'productivity tools',
        seed_terms: ['calendar'],
        competitors: ['Calendly'],
        geo: 'US',
        status: 'complete',
        started_at: '2024-01-01T00:00:00Z',
        finished_at: '2024-01-01T01:00:00Z',
        error: null,
        saturation_score: 75,
        longevity_score: 80,
        dissatisfaction_score: 60,
        misalignment_score: 55,
        opportunity_score: 78,
        confidence_score: 0.85,
      };

      const mockRun2 = {
        id: 'run-2',
        project_id: 'proj-1',
        niche_query: 'time tracking',
        seed_terms: ['timer'],
        competitors: ['Toggl'],
        geo: 'US',
        status: 'complete',
        started_at: '2024-01-02T00:00:00Z',
        finished_at: '2024-01-02T01:00:00Z',
        error: null,
        saturation_score: 65,
        longevity_score: 70,
        dissatisfaction_score: 55,
        misalignment_score: 50,
        opportunity_score: 68,
        confidence_score: 0.75,
      };

      const mockSelect = jest.fn().mockReturnThis();
      const mockIn = jest.fn().mockReturnThis();
      const mockOrder = jest.fn().mockResolvedValue({
        data: [mockRun1, mockRun2],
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

      const result = await fetchRunsByIds(mockSupabase as any, ['run-1', 'run-2']);

      expect(mockSupabase.from).toHaveBeenCalledWith('runs');
      expect(mockIn).toHaveBeenCalledWith('id', ['run-1', 'run-2']);
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('run-1');
      expect(result[1].id).toBe('run-2');
    });

    it('should return empty array for empty IDs', async () => {
      const result = await fetchRunsByIds(mockSupabase as any, []);
      expect(result).toEqual([]);
    });
  });
});
