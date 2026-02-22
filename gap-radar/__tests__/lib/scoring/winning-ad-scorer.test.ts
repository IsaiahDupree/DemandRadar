import {
  scoreAd,
  scoreAndRank,
  filterWinners,
  scoreBatch,
  dbRecordToScoreInput,
  type AdScoreInput,
} from '@/lib/scoring/winning-ad-scorer';

describe('winning-ad-scorer', () => {
  // ── scoreAd ────────────────────────────────────────────────────

  describe('scoreAd', () => {
    it('returns 0 for empty input', () => {
      const result = scoreAd({});
      expect(result.total).toBe(0);
      expect(result.runPhase).toBe('unknown');
      expect(result.runDays).toBe(0);
    });

    it('scores a testing-phase ad (< 7 days)', () => {
      const threeDaysAgo = new Date(Date.now() - 3 * 86400000).toISOString();
      const result = scoreAd({ firstSeen: threeDaysAgo, isActive: true });
      expect(result.runDays).toBeGreaterThanOrEqual(2);
      expect(result.runDays).toBeLessThanOrEqual(4);
      expect(result.runPhase).toBe('testing');
      // Active (15) + run time (~4) = ~19
      expect(result.total).toBeGreaterThan(10);
      expect(result.total).toBeLessThan(30);
    });

    it('scores a promising ad (7-30 days)', () => {
      const fifteenDaysAgo = new Date(Date.now() - 15 * 86400000).toISOString();
      const result = scoreAd({ firstSeen: fifteenDaysAgo, isActive: true });
      expect(result.runPhase).toBe('promising');
      expect(result.total).toBeGreaterThan(20);
    });

    it('scores a winner ad (30-90 days)', () => {
      const sixtyDaysAgo = new Date(Date.now() - 60 * 86400000).toISOString();
      const result = scoreAd({
        firstSeen: sixtyDaysAgo,
        isActive: true,
        hasMultipleVersions: true,
        platformCount: 3,
        hasCta: true,
        hasLandingUrl: true,
        mediaType: 'video',
      });
      expect(result.runPhase).toBe('winner');
      // Should be high: run time (~25) + active(15) + multi(15) + platform(7) + completeness(7+) 
      expect(result.total).toBeGreaterThan(60);
    });

    it('scores an evergreen ad (90+ days)', () => {
      const oneTwentyDaysAgo = new Date(Date.now() - 120 * 86400000).toISOString();
      const result = scoreAd({
        firstSeen: oneTwentyDaysAgo,
        isActive: true,
        hasMultipleVersions: true,
        sharedCreativeCount: 5,
        platformCount: 4,
        hasCta: true,
        hasLandingUrl: true,
        hasHeadline: true,
        mediaType: 'video',
      });
      expect(result.runPhase).toBe('evergreen');
      expect(result.total).toBeGreaterThan(80);
    });

    it('gives no active bonus for inactive ads', () => {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString();
      const active = scoreAd({ firstSeen: thirtyDaysAgo, isActive: true });
      const inactive = scoreAd({
        firstSeen: thirtyDaysAgo,
        lastSeen: new Date().toISOString(),
        isActive: false,
      });
      expect(active.breakdown.activeBonus).toBe(15);
      expect(inactive.breakdown.activeBonus).toBe(0);
      expect(active.total).toBeGreaterThan(inactive.total);
    });

    it('gives multi-version bonus', () => {
      const base = { firstSeen: new Date(Date.now() - 10 * 86400000).toISOString(), isActive: true };
      const without = scoreAd(base);
      const withMV = scoreAd({ ...base, hasMultipleVersions: true });
      expect(withMV.breakdown.multiVersionBonus).toBe(15);
      expect(without.breakdown.multiVersionBonus).toBe(0);
      expect(withMV.total - without.total).toBe(15);
    });

    it('scores platform breadth correctly', () => {
      const base: AdScoreInput = { firstSeen: new Date(Date.now() - 30 * 86400000).toISOString(), isActive: true };
      expect(scoreAd({ ...base, platformCount: 1 }).breakdown.platformBreadth).toBe(0);
      expect(scoreAd({ ...base, platformCount: 2 }).breakdown.platformBreadth).toBe(4);
      expect(scoreAd({ ...base, platformCount: 3 }).breakdown.platformBreadth).toBe(7);
      expect(scoreAd({ ...base, platformCount: 5 }).breakdown.platformBreadth).toBe(10);
    });

    it('scores creative sharing correctly', () => {
      const base: AdScoreInput = { firstSeen: new Date(Date.now() - 30 * 86400000).toISOString(), isActive: true };
      expect(scoreAd({ ...base, sharedCreativeCount: 0 }).breakdown.creativeSharingBonus).toBe(0);
      expect(scoreAd({ ...base, sharedCreativeCount: 2 }).breakdown.creativeSharingBonus).toBe(3);
      expect(scoreAd({ ...base, sharedCreativeCount: 5 }).breakdown.creativeSharingBonus).toBe(6);
      expect(scoreAd({ ...base, sharedCreativeCount: 20 }).breakdown.creativeSharingBonus).toBe(10);
    });

    it('handles invalid date strings', () => {
      const result = scoreAd({ firstSeen: 'not-a-date', isActive: true });
      expect(result.runDays).toBe(0);
      expect(result.runPhase).toBe('unknown');
    });

    it('caps total at 100', () => {
      const result = scoreAd({
        firstSeen: new Date(Date.now() - 365 * 86400000).toISOString(),
        isActive: true,
        hasMultipleVersions: true,
        sharedCreativeCount: 50,
        platformCount: 6,
        hasCta: true,
        hasLandingUrl: true,
        hasHeadline: true,
        mediaType: 'video',
      });
      expect(result.total).toBeLessThanOrEqual(100);
    });
  });

  // ── scoreAndRank ───────────────────────────────────────────────

  describe('scoreAndRank', () => {
    it('sorts ads by score descending', () => {
      const ads: AdScoreInput[] = [
        { firstSeen: new Date(Date.now() - 5 * 86400000).toISOString(), isActive: true },
        { firstSeen: new Date(Date.now() - 60 * 86400000).toISOString(), isActive: true, hasMultipleVersions: true },
        { firstSeen: new Date(Date.now() - 15 * 86400000).toISOString(), isActive: true },
      ];
      const ranked = scoreAndRank(ads);
      expect(ranked).toHaveLength(3);
      expect(ranked[0]._score.total).toBeGreaterThanOrEqual(ranked[1]._score.total);
      expect(ranked[1]._score.total).toBeGreaterThanOrEqual(ranked[2]._score.total);
      // The 60-day ad with multi-version should be first
      expect(ranked[0]._score.runPhase).toBe('winner');
    });

    it('handles empty array', () => {
      expect(scoreAndRank([])).toEqual([]);
    });
  });

  // ── filterWinners ──────────────────────────────────────────────

  describe('filterWinners', () => {
    it('filters to only high-score ads', () => {
      const ads: AdScoreInput[] = [
        {},
        { firstSeen: new Date(Date.now() - 5 * 86400000).toISOString(), isActive: true },
        { firstSeen: new Date(Date.now() - 90 * 86400000).toISOString(), isActive: true, hasMultipleVersions: true, platformCount: 3 },
      ];
      const winners = filterWinners(ads, 50);
      expect(winners.length).toBeGreaterThanOrEqual(1);
      winners.forEach(w => expect(w._score.total).toBeGreaterThanOrEqual(50));
    });
  });

  // ── DB record conversion ───────────────────────────────────────

  describe('dbRecordToScoreInput / scoreBatch', () => {
    it('converts DB records and scores them', () => {
      const records = [
        {
          id: 'a1',
          first_seen: new Date(Date.now() - 45 * 86400000).toISOString(),
          is_active: true,
          media_type: 'video',
          cta: 'Shop Now',
          landing_url: 'https://example.com',
          headline: 'Test',
          has_multiple_versions: true,
          shared_creative_count: 3,
          platform_count: 2,
        },
        {
          id: 'a2',
          first_seen: null,
          is_active: false,
        },
      ];

      const results = scoreBatch(records);
      expect(results).toHaveLength(2);
      expect(results[0].id).toBe('a1');
      expect(results[0].win_score).toBeGreaterThan(50);
      expect(results[0].run_phase).toBe('winner');
      expect(results[1].id).toBe('a2');
      expect(results[1].win_score).toBe(0);
      expect(results[1].run_phase).toBe('unknown');
    });
  });
});
