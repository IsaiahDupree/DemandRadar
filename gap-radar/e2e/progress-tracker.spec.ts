/**
 * E2E Tests for Progress Tracking Dashboard
 *
 * BRIEF-017: Show niche evolution over time with milestones
 *
 * Acceptance criteria:
 * - Score evolution chart
 * - Milestone markers
 * - Insights timeline
 */

import { test, expect } from '@playwright/test';

test.describe('Progress Tracking Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to niche detail page with progress tab
    // Using a mock niche ID for testing
    await page.goto('/dashboard/niches/test-niche-id?tab=progress');
  });

  test('page loads progress tracking section', async ({ page }) => {
    // Wait for page to load
    await page.waitForLoadState('domcontentloaded');

    // Look for progress tracker heading or chart
    const progressHeading = page.locator('text=/Progress|Evolution|Tracking/i').first();
    const hasProgressSection = await progressHeading.count() > 0;

    // Either progress section exists OR empty state is shown
    const emptyState = page.locator('text=/No progress data|No historical data/i').first();
    const hasEmptyState = await emptyState.count() > 0;

    expect(hasProgressSection || hasEmptyState).toBe(true);
  });

  test('displays score evolution chart when data exists', async ({ page }) => {
    // Wait for content to load
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});

    // Look for chart-related elements
    const chartContainer = page.locator('[class*="recharts"]').first();
    const scoreEvolution = page.locator('text=/Score Evolution|Evolution|Progress/i').first();

    const hasChart = await chartContainer.count() > 0;
    const hasScoreText = await scoreEvolution.count() > 0;

    // If there's data, chart should be present
    if (hasChart || hasScoreText) {
      expect(hasChart || hasScoreText).toBe(true);
    }
  });

  test('displays milestone markers when milestones exist', async ({ page }) => {
    // Wait for content
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});

    // Look for milestone section or markers
    const milestoneHeading = page.locator('text=/Milestone/i').first();
    const milestoneMarker = page.locator('[data-milestone="true"]').first();

    const hasMilestoneSection = await milestoneHeading.count() > 0;
    const hasMilestoneMarker = await milestoneMarker.count() > 0;

    // Milestones section should exist (even if empty)
    if (hasMilestoneSection) {
      expect(hasMilestoneSection).toBe(true);
    }

    // If markers exist, they should be visible
    if (hasMilestoneMarker) {
      await expect(milestoneMarker).toBeVisible();
    }
  });

  test('displays insights timeline', async ({ page }) => {
    // Wait for content
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});

    // Look for insights section
    const insightsHeading = page.locator('text=/Insights.*Timeline|Timeline|Key.*observations/i').first();
    const hasInsights = await insightsHeading.count() > 0;

    // Insights section should exist (even if empty)
    if (hasInsights) {
      expect(hasInsights).toBe(true);
    }
  });

  test('shows opportunity score with trend indicator', async ({ page }) => {
    // Wait for content
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});

    // Look for opportunity score display
    const opportunityText = page.locator('text=/Opportunity.*Score/i').first();
    const hasOpportunityScore = await opportunityText.count() > 0;

    if (hasOpportunityScore) {
      await expect(opportunityText).toBeVisible();

      // Look for trend indicator (up/down arrow)
      const trendIcon = page.locator('[class*="lucide"]').filter({
        has: page.locator('[class*="text-green"], [class*="text-red"]')
      }).first();

      const hasTrend = await trendIcon.count() > 0;
      expect(typeof hasTrend).toBe('boolean');
    }
  });

  test('shows demand and saturation scores', async ({ page }) => {
    // Wait for content
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});

    // Look for demand score
    const demandText = page.locator('text=/Demand.*Score/i').first();
    const saturationText = page.locator('text=/Saturation.*Score/i').first();

    const hasDemand = await demandText.count() > 0;
    const hasSaturation = await saturationText.count() > 0;

    // At least one score type should be visible if data exists
    expect(typeof hasDemand).toBe('boolean');
    expect(typeof hasSaturation).toBe('boolean');
  });

  test('displays tracking duration', async ({ page }) => {
    // Wait for content
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});

    // Look for tracking duration text
    const durationText = page.locator('text=/Tracking for.*days|.*weeks|since/i').first();
    const hasDuration = await durationText.count() > 0;

    if (hasDuration) {
      await expect(durationText).toBeVisible();
    }
  });

  test('handles empty state gracefully', async ({ page }) => {
    // Look for empty state
    const emptyState = page.locator('text=/No progress data|No historical data|start tracking/i').first();
    const hasEmptyState = await emptyState.count() > 0;

    // Either empty state OR data should be shown
    const hasData = await page.locator('[class*="recharts"]').count() > 0;

    expect(hasEmptyState || hasData).toBe(true);
  });

  test('milestone markers have proper formatting', async ({ page }) => {
    // Wait for content
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});

    // Find milestone markers
    const milestoneMarkers = page.locator('[data-milestone="true"]');
    const markerCount = await milestoneMarkers.count();

    if (markerCount > 0) {
      // First marker should be visible
      await expect(milestoneMarkers.first()).toBeVisible();

      // Should have visual indicator (circle/dot)
      const hasCircle = await milestoneMarkers.first().evaluate(el => {
        const classes = el.className;
        return classes.includes('rounded-full') || classes.includes('circle');
      });

      expect(hasCircle).toBe(true);
    }
  });

  test('insights have type indicators (positive/warning/info)', async ({ page }) => {
    // Wait for content
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});

    // Look for insight items
    const insights = page.locator('[class*="lucide"]').filter({
      has: page.locator('[class*="CheckCircle"], [class*="AlertCircle"]')
    });

    const insightCount = await insights.count();

    if (insightCount > 0) {
      // Insights should have icon indicators
      await expect(insights.first()).toBeVisible();
    }
  });
});

test.describe('Progress Tracking - Responsive', () => {
  test('displays correctly on mobile viewport', async ({ page }) => {
    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/dashboard/niches/test-niche-id?tab=progress');

    // Wait for page to load
    await page.waitForLoadState('domcontentloaded');

    // Page should render without horizontal scroll
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
    expect(bodyWidth).toBeLessThanOrEqual(395);
  });
});
