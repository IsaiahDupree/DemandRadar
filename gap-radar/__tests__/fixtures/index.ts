/**
 * Test fixtures for unit and integration tests
 *
 * This file provides test data that was previously in src/lib/mock-data.ts
 * It should ONLY be used in test files, never in production code.
 */

import {
  Run,
  AdCreative,
  RedditMention,
  GapOpportunity,
  ConceptIdea,
  Cluster,
  AppStoreResult,
  UGCAsset,
  UGCRecommendations,
} from '@/types';

export const testRuns: Run[] = [
  {
    id: '1',
    projectId: 'proj-1',
    nicheQuery: 'AI watermark remover',
    seedTerms: ['watermark remover', 'remove watermark', 'watermark removal tool', 'AI image editor'],
    competitors: ['remove.bg', 'watermarkremover.io', 'apowersoft'],
    geo: 'US',
    status: 'complete',
    startedAt: new Date('2025-01-10T10:00:00'),
    finishedAt: new Date('2025-01-10T10:08:32'),
    scores: {
      saturation: 67,
      longevity: 78,
      dissatisfaction: 72,
      misalignment: 58,
      opportunity: 74,
      confidence: 0.82,
    },
  },
  {
    id: '2',
    projectId: 'proj-1',
    nicheQuery: 'Personal CRM app',
    seedTerms: ['personal crm', 'relationship manager', 'contact manager', 'networking app'],
    competitors: ['clay.earth', 'dex.app', 'monica.com'],
    geo: 'US',
    status: 'complete',
    startedAt: new Date('2025-01-12T14:00:00'),
    finishedAt: new Date('2025-01-12T14:07:15'),
    scores: {
      saturation: 45,
      longevity: 65,
      dissatisfaction: 81,
      misalignment: 73,
      opportunity: 82,
      confidence: 0.78,
    },
  },
  {
    id: '3',
    projectId: 'proj-1',
    nicheQuery: 'AI meeting notes',
    seedTerms: ['meeting notes', 'meeting transcription', 'ai notetaker', 'meeting summary'],
    competitors: ['otter.ai', 'fireflies.ai', 'grain.com'],
    geo: 'US',
    status: 'running',
    startedAt: new Date('2025-01-13T22:00:00'),
    scores: {
      saturation: 0,
      longevity: 0,
      dissatisfaction: 0,
      misalignment: 0,
      opportunity: 0,
      confidence: 0,
    },
  },
];

export const testGapOpportunities: GapOpportunity[] = [
  {
    id: 'gap-1',
    runId: '1',
    gapType: 'product',
    title: 'Edge quality is the #1 complaint but no ads address it',
    problem: 'Users consistently complain about artifacts and blurred edges after watermark removal, but advertisers focus on speed and price instead of quality.',
    evidenceAds: [
      { id: 'ad-1', snippet: 'Remove watermarks from any image in seconds' },
      { id: 'ad-2', snippet: '100% free, unlimited usage' },
    ],
    evidenceReddit: [
      { id: 'reddit-1', snippet: 'they all leave artifacts or blur the edges' },
      { id: 'reddit-3', snippet: 'leaves a halo effect around where the watermark was' },
    ],
    recommendation: 'Build "edge-preserve mode" as a core differentiator. Lead ads with "Clean edges guaranteed" + before/after comparisons showing edge quality.',
    opportunityScore: 89,
    confidence: 0.87,
  },
  {
    id: 'gap-2',
    runId: '1',
    gapType: 'pricing',
    title: 'Pricing feels like a scam - transparency gap',
    problem: 'Users feel subscription pricing is exploitative for a simple tool. Ads hide pricing until deep in funnel.',
    evidenceAds: [
      { id: 'ad-1', snippet: 'Try free now' },
      { id: 'ad-3', snippet: 'Start your free trial' },
    ],
    evidenceReddit: [
      { id: 'reddit-2', snippet: 'They charge $20/month and the results are garbage' },
      { id: 'reddit-4', snippet: 'They want $10/image or $30/month' },
    ],
    recommendation: 'Show transparent pricing in ads. Consider one-time payment or generous free tier (10 images/month). Lead with "No subscription required."',
    opportunityScore: 76,
    confidence: 0.82,
  },
];

export const testClusters: Cluster[] = [
  {
    id: 'cluster-1',
    runId: '1',
    clusterType: 'objection',
    label: 'Poor edge quality / artifacts',
    examples: [
      { id: 'reddit-1', snippet: 'they all leave artifacts or blur the edges' },
      { id: 'reddit-3', snippet: 'leaves a halo effect around where the watermark was' },
    ],
    frequency: 47,
    intensity: 0.85,
  },
  {
    id: 'cluster-2',
    runId: '1',
    clusterType: 'objection',
    label: 'Overpriced / pricing friction',
    examples: [
      { id: 'reddit-2', snippet: 'They charge $20/month and the results are garbage' },
      { id: 'reddit-4', snippet: 'They want $10/image or $30/month' },
    ],
    frequency: 38,
    intensity: 0.78,
  },
];

export const testAdCreatives: AdCreative[] = [
  {
    id: 'ad-1',
    runId: '1',
    source: 'meta',
    advertiserName: 'WatermarkRemover Pro',
    creativeText: 'Remove watermarks from any image in seconds! AI-powered, no signup required. Try free now.',
    headline: 'Remove Watermarks Instantly',
    cta: 'Try Free',
    landingUrl: 'https://watermarkremoverpro.com',
    firstSeen: new Date('2024-08-15'),
    lastSeen: new Date('2025-01-13'),
    isActive: true,
    mediaType: 'video',
    daysRunning: 151,
  },
];

export const testRedditMentions: RedditMention[] = [
  {
    id: 'reddit-1',
    runId: '1',
    subreddit: 'r/graphic_design',
    type: 'post',
    title: 'Best watermark remover that actually works?',
    text: 'I\'ve tried like 5 different tools and they all leave artifacts or blur the edges. Anyone found one that actually preserves quality?',
    score: 234,
    numComments: 89,
    createdAt: new Date('2025-01-08'),
    permalink: '/r/graphic_design/comments/xyz123',
    matchedEntities: ['watermark remover'],
  },
];

export const testConceptIdeas: ConceptIdea[] = [
  {
    id: 'concept-1',
    runId: '1',
    name: 'EdgeGuard Watermark Remover',
    oneLiner: 'The only watermark remover that guarantees clean edges - or your money back.',
    platformRecommendation: 'web',
    platformReasoning: 'Web allows faster iteration on AI model improvements. Users upload images anyway - no native mobile features needed. SEO can capture high-intent search traffic.',
    industry: 'Image Editing / Creative Tools',
    icp: 'Freelance designers, social media managers, content creators who need to quickly clean images',
    businessModel: 'b2c',
    gapThesis: 'Every competitor focuses on speed and price. None address the #1 user complaint: edge artifacts. Win by being the "quality-first" option.',
    mvpSpec: {
      mustHaves: [
        'Edge-preserve AI model (fine-tuned on edge cases)',
        'Before/after slider with zoom',
        'Transparent pricing on landing page',
        '10 free images/month, then $5/50 images',
        'Batch upload (up to 10)',
      ],
      nonGoals: [
        'Mobile app (v2)',
        'API access (v2)',
        'Team features',
        'Background removal (different product)',
      ],
      differentiator: 'Edge quality score shown before/after processing',
      pricingModel: 'Credits-based, no subscription',
      successCriteria: [
        '< 3% refund rate on edge quality complaints',
        '40%+ return user rate within 30 days',
        'CAC < $8 on Meta ads',
      ],
    },
    metrics: {
      cpcLow: 0.45,
      cpcExpected: 0.72,
      cpcHigh: 1.20,
      cacLow: 4.50,
      cacExpected: 7.20,
      cacHigh: 12.00,
      tamLow: 150000000,
      tamExpected: 280000000,
      tamHigh: 450000000,
      implementationDifficulty: 42,
      humanTouchLevel: 'low',
      autonomousSuitability: 'high',
      buildDifficulty: 38,
      distributionDifficulty: 55,
      opportunityScore: 84,
      confidence: 0.81,
    },
  },
];

export const testAppStoreResults: AppStoreResult[] = [
  {
    id: 'app-1',
    runId: '1',
    platform: 'ios',
    appName: 'Watermark Remover - Photo Edit',
    appId: '1234567890',
    developer: 'Photo Tools Inc',
    rating: 4.2,
    reviewCount: 12453,
    description: 'Remove watermarks from photos easily with AI technology.',
    category: 'Photo & Video',
    price: 'Free with IAP',
  },
];

export const testUGCAssets: UGCAsset[] = [
  {
    id: 'ugc-1',
    runId: '1',
    source: 'tiktok_top_ads',
    platform: 'tiktok',
    url: 'https://tiktok.com/@example/video/1',
    thumbnailUrl: '/placeholder-ugc-1.jpg',
    caption: 'POV: You finally found a watermark remover that actually works 🤯',
    createdAt: new Date('2025-01-05'),
    metrics: {
      views: 2450000,
      likes: 189000,
      comments: 4500,
      shares: 23000,
      reachUniqueUsers: 1800000,
      firstShown: new Date('2024-11-15'),
      lastShown: new Date('2025-01-13'),
      score: 92,
    },
    patterns: {
      hookType: 'POV / Relatable',
      format: 'Screen recording demo',
      proofType: 'Before/after comparison',
      objectionHandled: 'Quality concerns',
      ctaStyle: 'Link in bio',
      confidence: 0.89,
    },
  },
];

export const testUGCRecommendations: UGCRecommendations = {
  id: 'ugc-rec-1',
  runId: '1',
  hooks: [
    { text: 'POV: You finally found a watermark remover that doesn\'t destroy the edges', type: 'POV / Relatable' },
    { text: 'Stop wasting money on watermark tools that don\'t work', type: 'Pain point callout' },
  ],
  scripts: [
    {
      duration: '15s',
      outline: [
        '0-3s: Hook - "POV: You found a watermark remover that works"',
        '3-10s: Demo - Show before/after with edge zoom',
        '10-15s: CTA - "Link in bio, first 10 images free"',
      ],
    },
  ],
  shotList: [
    { shot: 'Screen recording: Upload watermarked image', notes: 'Show drag-and-drop, emphasize simplicity' },
    { shot: 'Screen recording: Processing with progress bar', notes: 'Keep brief, 2-3 seconds max' },
  ],
  angleMap: [
    { angle: 'Edge quality focus', priority: 'high', reasoning: 'Direct response to #1 objection. No competitors addressing this.' },
    { angle: 'Transparent pricing', priority: 'high', reasoning: 'Major pain point in Reddit data. Low-hanging fruit.' },
  ],
};
