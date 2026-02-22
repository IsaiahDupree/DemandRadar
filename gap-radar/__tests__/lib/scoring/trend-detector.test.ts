import {
  calculateTrendScore,
  detectTrendChange,
  buildSnapshotFromAds,
  type NicheSnapshot,
  type AdDataForTrend,
} from '@/lib/scoring/trend-detector';

describe('trend-detector', () => {
  // ── calculateTrendScore ────────────────────────────────────────

  describe('calculateTrendScore', () => {
    it('scores an emerging niche (many new advertisers, short runs)', () => {
      const snapshot: NicheSnapshot = {
        nicheQuery: 'ai writing tools',
        snapshotDate: '2026-02-22',
        activeAdvertisers: 20,
        newAdvertisers7d: 12,
        totalActiveAds: 40,
        avgRunDays: 8,
        medianRunDays: 5,
        adsWithVideoPct: 30,
        adsWithMultipleVersions: 3,
        topCtas: ['Try Free', 'Learn More'],
        topLandingDomains: ['example.com'],
      };
      const result = calculateTrendScore(snapshot);
      expect(result.trendPhase).toBe('emerging');
      expect(result.trendScore).toBeGreaterThan(30);
      expect(result.signals.newAdvertiserPct).toBe(60);
      expect(result.recommendation).toContain('Emerging');
    });

    it('scores a growing niche (many ads, moderate run times)', () => {
      const snapshot: NicheSnapshot = {
        nicheQuery: 'fitness supplements',
        snapshotDate: '2026-02-22',
        activeAdvertisers: 50,
        newAdvertisers7d: 8,
        totalActiveAds: 300,
        avgRunDays: 25,
        medianRunDays: 18,
        adsWithVideoPct: 50,
        adsWithMultipleVersions: 20,
        topCtas: ['Shop Now', 'Learn More', 'Get Offer'],
        topLandingDomains: ['supplement.com', 'vitamins.com'],
      };
      const result = calculateTrendScore(snapshot);
      expect(result.trendPhase).toBe('growing');
      expect(result.trendScore).toBeGreaterThan(50);
    });

    it('scores a mature niche (stable, long-running ads)', () => {
      const snapshot: NicheSnapshot = {
        nicheQuery: 'crm software',
        snapshotDate: '2026-02-22',
        activeAdvertisers: 30,
        newAdvertisers7d: 1,
        totalActiveAds: 200,
        avgRunDays: 90,
        medianRunDays: 75,
        adsWithVideoPct: 40,
        adsWithMultipleVersions: 15,
        topCtas: ['Start Free Trial'],
        topLandingDomains: ['hubspot.com', 'salesforce.com'],
      };
      const result = calculateTrendScore(snapshot);
      expect(result.trendPhase).toBe('mature');
      expect(result.recommendation).toContain('Mature');
    });

    it('scores a declining niche (few advertisers, no growth)', () => {
      const snapshot: NicheSnapshot = {
        nicheQuery: 'fax machine software',
        snapshotDate: '2026-02-22',
        activeAdvertisers: 3,
        newAdvertisers7d: 0,
        totalActiveAds: 5,
        avgRunDays: 120,
        medianRunDays: 100,
        adsWithVideoPct: 0,
        adsWithMultipleVersions: 0,
        topCtas: [],
        topLandingDomains: [],
      };
      const result = calculateTrendScore(snapshot);
      expect(result.trendPhase).toBe('declining');
      expect(result.trendScore).toBeLessThan(30);
    });

    it('handles empty snapshot', () => {
      const snapshot: NicheSnapshot = {
        nicheQuery: 'nothing',
        snapshotDate: '2026-02-22',
        activeAdvertisers: 0,
        newAdvertisers7d: 0,
        totalActiveAds: 0,
        avgRunDays: 0,
        medianRunDays: 0,
        adsWithVideoPct: 0,
        adsWithMultipleVersions: 0,
        topCtas: [],
        topLandingDomains: [],
      };
      const result = calculateTrendScore(snapshot);
      expect(result.trendScore).toBe(0);
    });
  });

  // ── detectTrendChange ──────────────────────────────────────────

  describe('detectTrendChange', () => {
    it('detects growth between two snapshots', () => {
      const previous: NicheSnapshot = {
        nicheQuery: 'ai tools',
        snapshotDate: '2026-02-15',
        activeAdvertisers: 20,
        newAdvertisers7d: 3,
        totalActiveAds: 100,
        avgRunDays: 15,
        medianRunDays: 10,
        adsWithVideoPct: 25,
        adsWithMultipleVersions: 5,
        topCtas: [],
        topLandingDomains: [],
      };
      const current: NicheSnapshot = {
        nicheQuery: 'ai tools',
        snapshotDate: '2026-02-22',
        activeAdvertisers: 35,
        newAdvertisers7d: 10,
        totalActiveAds: 200,
        avgRunDays: 18,
        medianRunDays: 12,
        adsWithVideoPct: 40,
        adsWithMultipleVersions: 12,
        topCtas: [],
        topLandingDomains: [],
      };

      const result = detectTrendChange(current, previous);
      expect(result.delta.advertiserChange).toBe(15);
      expect(result.delta.advertiserGrowthPct).toBe(75);
      expect(result.delta.adCountChange).toBe(100);
      expect(result.delta.adGrowthPct).toBe(100);
      expect(result.trendScore).toBeGreaterThan(40);
    });

    it('detects decline between two snapshots', () => {
      const previous: NicheSnapshot = {
        nicheQuery: 'legacy tool',
        snapshotDate: '2026-02-15',
        activeAdvertisers: 30,
        newAdvertisers7d: 5,
        totalActiveAds: 150,
        avgRunDays: 40,
        medianRunDays: 30,
        adsWithVideoPct: 20,
        adsWithMultipleVersions: 5,
        topCtas: [],
        topLandingDomains: [],
      };
      const current: NicheSnapshot = {
        nicheQuery: 'legacy tool',
        snapshotDate: '2026-02-22',
        activeAdvertisers: 20,
        newAdvertisers7d: 0,
        totalActiveAds: 80,
        avgRunDays: 60,
        medianRunDays: 50,
        adsWithVideoPct: 15,
        adsWithMultipleVersions: 2,
        topCtas: [],
        topLandingDomains: [],
      };

      const result = detectTrendChange(current, previous);
      expect(result.delta.advertiserChange).toBe(-10);
      expect(result.delta.adCountChange).toBe(-70);
    });
  });

  // ── buildSnapshotFromAds ───────────────────────────────────────

  describe('buildSnapshotFromAds', () => {
    it('builds a snapshot from raw ad data', () => {
      const ads: AdDataForTrend[] = [
        { advertiserName: 'BrandA', isActive: true, runDays: 45, mediaType: 'video', cta: 'Shop Now', landingDomain: 'branda.com' },
        { advertiserName: 'BrandA', isActive: true, runDays: 30, mediaType: 'image', cta: 'Learn More', landingDomain: 'branda.com' },
        { advertiserName: 'BrandB', isActive: true, runDays: 10, mediaType: 'video', hasMultipleVersions: true, cta: 'Shop Now', landingDomain: 'brandb.com' },
        { advertiserName: 'BrandC', isActive: false, runDays: 5, mediaType: 'image', landingDomain: 'brandc.com' },
        { advertiserName: 'NewBrand', isActive: true, runDays: 3, mediaType: 'video', cta: 'Try Free', landingDomain: 'new.com' },
      ];

      const snapshot = buildSnapshotFromAds('test niche', ads, ['BrandA', 'BrandB']);
      expect(snapshot.nicheQuery).toBe('test niche');
      expect(snapshot.activeAdvertisers).toBe(3); // A, B, NewBrand (C is inactive)
      expect(snapshot.newAdvertisers7d).toBe(1); // NewBrand
      expect(snapshot.totalActiveAds).toBe(4); // 4 active
      expect(snapshot.avgRunDays).toBeGreaterThan(0);
      expect(snapshot.adsWithVideoPct).toBeGreaterThan(0);
      expect(snapshot.adsWithMultipleVersions).toBe(1);
      expect(snapshot.topCtas).toContain('Shop Now');
      expect(snapshot.topLandingDomains.length).toBeGreaterThan(0);
    });

    it('handles empty ads array', () => {
      const snapshot = buildSnapshotFromAds('empty', []);
      expect(snapshot.activeAdvertisers).toBe(0);
      expect(snapshot.totalActiveAds).toBe(0);
      expect(snapshot.avgRunDays).toBe(0);
    });
  });
});
