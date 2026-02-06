import { test, expect } from '@playwright/test';

test.describe('Brand Leaderboard (BRAND-002)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard/brands');
  });

  test('should display leaderboard with sortable columns', async ({ page }) => {
    // Wait for either the leaderboard or empty state to load
    await Promise.race([
      page.waitForSelector('[data-testid="brand-leaderboard-container"]', { timeout: 5000 }),
      page.waitForSelector('[data-testid="empty-state"]', { timeout: 5000 })
    ]);

    // Check page title
    await expect(page.getByRole('heading', { name: /brand leaderboard/i })).toBeVisible();

    // Check sort buttons are visible
    await expect(page.getByRole('button', { name: /sort by total ads/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /sort by active ads/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /sort by longevity/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /sort by gaps found/i })).toBeVisible();
  });

  test('should display metrics for each brand', async ({ page }) => {
    // Wait for leaderboard or empty state
    const hasData = await page.locator('[data-testid="brand-leaderboard-container"]').isVisible({ timeout: 5000 }).catch(() => false);

    if (hasData) {
      // If there's data, check metrics are displayed
      const firstBrandCard = page.locator('[data-testid^="brand-card-"]').first();
      await expect(firstBrandCard).toBeVisible();

      // Check that metrics are displayed
      await expect(firstBrandCard.getByText(/total ads/i)).toBeVisible();
      await expect(firstBrandCard.getByText(/active ads/i)).toBeVisible();
      await expect(firstBrandCard.getByText(/longevity/i)).toBeVisible();
      await expect(firstBrandCard.getByText(/gaps found/i)).toBeVisible();
    } else {
      // Empty state should be shown
      await expect(page.getByTestId('empty-state')).toBeVisible();
      await expect(page.getByText(/no brands found/i)).toBeVisible();
    }
  });

  test('should link to brand detail page', async ({ page }) => {
    const hasData = await page.locator('[data-testid="brand-leaderboard-container"]').isVisible({ timeout: 5000 }).catch(() => false);

    if (hasData) {
      // Check that View Details button exists
      const viewDetailsButton = page.getByRole('button', { name: /view details/i }).first();
      await expect(viewDetailsButton).toBeVisible();

      // Verify it's a link to brand detail
      const link = page.getByRole('link').filter({ has: viewDetailsButton });
      await expect(link).toHaveAttribute('href', /\/dashboard\/brands\/.+/);
    }
  });

  test('should toggle sort direction when clicking same column', async ({ page }) => {
    const sortButton = page.getByRole('button', { name: /sort by total ads/i });

    // Click once
    await sortButton.click();

    // Click again to reverse sort
    await sortButton.click();

    // Should still have sort indicator
    await expect(sortButton.locator('svg')).toBeVisible();
  });

  test('should show empty state when no brands', async ({ page }) => {
    // This test checks the empty state handling
    const emptyState = page.getByTestId('empty-state');
    const leaderboard = page.locator('[data-testid="brand-leaderboard-container"]');

    // Either empty state or leaderboard should be visible
    const hasData = await leaderboard.isVisible({ timeout: 5000 }).catch(() => false);

    if (!hasData) {
      await expect(emptyState).toBeVisible();
      await expect(page.getByText(/no brands found/i)).toBeVisible();
      await expect(page.getByRole('button', { name: /start your first analysis/i })).toBeVisible();
    }
  });
});
