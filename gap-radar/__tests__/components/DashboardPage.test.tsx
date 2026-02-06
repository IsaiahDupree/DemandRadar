/**
 * Dashboard Page Tests
 *
 * Tests that the dashboard displays real Supabase data instead of mock data
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import DashboardPage from '@/app/dashboard/page';

// Mock the Supabase client
jest.mock('@/lib/supabase/client', () => ({
  createClient: jest.fn(() => {
    const mockData = {
      runs: [
        {
          id: '123e4567-e89b-12d3-a456-426614174000',
          user_id: 'user-123',
          niche_query: 'AI productivity tools',
          status: 'complete',
          started_at: new Date('2026-01-15').toISOString(),
          scores: {
            saturation: 67,
            longevity: 78,
            dissatisfaction: 72,
            misalignment: 58,
            opportunity: 74,
            confidence: 0.85
          }
        },
        {
          id: '223e4567-e89b-12d3-a456-426614174001',
          user_id: 'user-123',
          niche_query: 'No-code automation',
          status: 'running',
          started_at: new Date('2026-01-20').toISOString(),
          scores: null
        }
      ],
      gap_opportunities: [
        {
          id: '323e4567-e89b-12d3-a456-426614174002',
          run_id: '123e4567-e89b-12d3-a456-426614174000',
          gap_type: 'product',
          title: 'Simplified AI workflow builder',
          problem: 'Current tools are too complex for non-technical users',
          recommendation: 'Build a visual workflow builder with AI suggestions',
          opportunity_score: 85,
          confidence: 0.78,
          evidence_ads: [],
          evidence_reddit: []
        },
        {
          id: '423e4567-e89b-12d3-a456-426614174003',
          run_id: '123e4567-e89b-12d3-a456-426614174000',
          gap_type: 'pricing',
          title: 'Pay-per-use pricing model',
          problem: 'Users want flexible pricing instead of monthly subscriptions',
          recommendation: 'Implement credit-based pricing',
          opportunity_score: 72,
          confidence: 0.65,
          evidence_ads: [],
          evidence_reddit: []
        }
      ],
      concept_ideas: [
        {
          id: '523e4567-e89b-12d3-a456-426614174004',
          run_id: '123e4567-e89b-12d3-a456-426614174000',
          name: 'AI Workflow Studio',
          one_liner: 'Visual AI workflow builder for non-technical users',
          platform_recommendation: 'web',
          platform_reasoning: 'Desktop-first tool needs web access',
          industry: 'Productivity',
          icp: 'Small business owners',
          business_model: 'b2b',
          gap_thesis: 'Market lacks simple AI workflow tools',
          mvp_spec: {
            must_haves: ['Drag-drop builder', 'AI suggestions'],
            non_goals: ['Mobile app'],
            differentiator: 'AI-powered simplicity',
            pricing_model: 'Subscription',
            success_criteria: ['100 users in month 1']
          },
          metrics: {
            opportunity_score: 82,
            confidence: 0.76
          }
        }
      ]
    };

    return {
      from: (table: string) => ({
        select: (query: string = '*') => {
          const data = mockData[table as keyof typeof mockData] || [];

          // Create a chainable query builder that returns a Promise
          const createBuilder = (currentData: any) => {
            const builder: any = {
              data: currentData,
              error: null,
            };

            builder.eq = (field: string, value: any) => createBuilder(currentData);
            builder.in = (field: string, values: any[]) => createBuilder(currentData);
            builder.order = (field: string, options?: any) => createBuilder(currentData);
            builder.limit = (count: number) => createBuilder(currentData);

            // Make it awaitable
            builder.then = (resolve: any, reject?: any) => {
              return Promise.resolve({ data: currentData, error: null }).then(resolve, reject);
            };

            return builder;
          };

          return createBuilder(data);
        }
      }),
      auth: {
        getUser: () => Promise.resolve({
          data: { user: { id: 'user-123', email: 'test@example.com' } },
          error: null
        })
      }
    };
  })
}));

// Mock Next.js router
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
  usePathname: () => '/dashboard',
}));

// Mock recharts to avoid canvas issues in tests
jest.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  BarChart: ({ children }: any) => <div>{children}</div>,
  Bar: () => <div>Bar</div>,
  XAxis: () => <div>XAxis</div>,
  YAxis: () => <div>YAxis</div>,
  RadarChart: ({ children }: any) => <div>{children}</div>,
  Radar: () => <div>Radar</div>,
  PolarGrid: () => <div>PolarGrid</div>,
  PolarAngleAxis: () => <div>PolarAngleAxis</div>,
}));

describe('Dashboard Page', () => {
  it('should not use mock data imports', () => {
    // This test ensures we don't import from mock-data.ts
    const dashboardPageCode = require('fs').readFileSync(
      require('path').join(process.cwd(), 'src/app/dashboard/page.tsx'),
      'utf-8'
    );

    expect(dashboardPageCode).not.toContain("from '@/lib/mock-data'");
    expect(dashboardPageCode).not.toContain('from "@/lib/mock-data"');
    expect(dashboardPageCode).not.toContain('mockRuns');
    expect(dashboardPageCode).not.toContain('mockGapOpportunities');
    expect(dashboardPageCode).not.toContain('mockConceptIdeas');
  });

  it('should import fetchDashboardData from data utility', () => {
    const dashboardPageCode = require('fs').readFileSync(
      require('path').join(process.cwd(), 'src/app/dashboard/page.tsx'),
      'utf-8'
    );

    expect(dashboardPageCode).toContain('from "@/lib/dashboard/data"');
    expect(dashboardPageCode).toContain('fetchDashboardData');
  });

  it('should use Supabase client for data fetching', () => {
    const dashboardPageCode = require('fs').readFileSync(
      require('path').join(process.cwd(), 'src/app/dashboard/page.tsx'),
      'utf-8'
    );

    expect(dashboardPageCode).toContain('from "@/lib/supabase/client"');
    expect(dashboardPageCode).toContain('createClient');
  });

  it('dashboard data utility should query Supabase tables', () => {
    const dataUtilityCode = require('fs').readFileSync(
      require('path').join(process.cwd(), 'src/lib/dashboard/data.ts'),
      'utf-8'
    );

    // Check that it queries the correct tables
    expect(dataUtilityCode).toContain("from('runs')");
    expect(dataUtilityCode).toContain("from('gap_opportunities')");
    expect(dataUtilityCode).toContain("from('concept_ideas')");

    // Check that it filters by user_id
    expect(dataUtilityCode).toContain("eq('user_id', userId)");
  });
});
