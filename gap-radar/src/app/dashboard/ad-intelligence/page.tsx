"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Eye,
  Trophy,
  TrendingUp,
  TrendingDown,
  Users,
  Search,
  Filter,
  ExternalLink,
  Clock,
  Zap,
  BarChart3,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Sparkles,
  Globe,
  Video,
  Image as ImageIcon,
  Activity,
} from 'lucide-react';

// ── Types ────────────────────────────────────────────────────────

interface WinnerAd {
  id: string;
  advertiser_name: string;
  creative_text: string;
  headline?: string;
  description?: string;
  cta?: string;
  landing_url?: string;
  landing_domain?: string;
  first_seen?: string;
  is_active?: boolean;
  media_type?: string;
  image_url?: string;
  video_url?: string;
  win_score?: number;
  run_days?: number;
  run_phase?: string;
  platform_count?: number;
  has_multiple_versions?: boolean;
  library_id?: string;
}

interface TrendSnapshot {
  id: string;
  niche_query: string;
  snapshot_date: string;
  active_advertisers: number;
  new_advertisers_7d: number;
  total_active_ads: number;
  avg_run_days: number;
  ads_with_video_pct: number;
  trend_score: number;
  trend_phase: string;
  top_ctas?: string[];
  top_landing_domains?: string[];
  delta?: {
    advertiserChange: number;
    adCountChange: number;
    scoreChange: number;
    avgRunDaysChange: number;
  };
}

interface Advertiser {
  id: string;
  name: string;
  page_slug?: string;
  profile_url?: string;
  total_ads_seen: number;
  active_ads_count: number;
  last_seen_at?: string;
}

interface ScrapeSession {
  id: string;
  query: string;
  country: string;
  total_results: number;
  ads_extracted: number;
  ads_new: number;
  ads_updated: number;
  scraped_by: string;
  duration_ms?: number;
  created_at: string;
}

// ── Helpers ──────────────────────────────────────────────────────

function getPhaseBadge(phase?: string) {
  const config: Record<string, { color: string; label: string }> = {
    testing: { color: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300', label: 'Testing' },
    promising: { color: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300', label: 'Promising' },
    winner: { color: 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300', label: 'Winner' },
    evergreen: { color: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300', label: 'Evergreen' },
    unknown: { color: 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400', label: 'Unknown' },
  };
  const c = config[phase || 'unknown'] || config.unknown;
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${c.color}`}>{c.label}</span>;
}

function getTrendPhaseBadge(phase?: string) {
  const config: Record<string, { color: string; icon: React.ReactNode; label: string }> = {
    emerging: { color: 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300', icon: <Zap className="h-3 w-3" />, label: 'Emerging' },
    growing: { color: 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300', icon: <TrendingUp className="h-3 w-3" />, label: 'Growing' },
    mature: { color: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300', icon: <Activity className="h-3 w-3" />, label: 'Mature' },
    declining: { color: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300', icon: <TrendingDown className="h-3 w-3" />, label: 'Declining' },
  };
  const c = config[phase || 'mature'] || config.mature;
  return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${c.color}`}>{c.icon}{c.label}</span>;
}

function getScoreColor(score: number): string {
  if (score >= 80) return 'text-green-600 dark:text-green-400';
  if (score >= 60) return 'text-blue-600 dark:text-blue-400';
  if (score >= 40) return 'text-amber-600 dark:text-amber-400';
  return 'text-gray-500';
}

function getScoreBarColor(score: number): string {
  if (score >= 80) return 'bg-green-500';
  if (score >= 60) return 'bg-blue-500';
  if (score >= 40) return 'bg-amber-500';
  return 'bg-gray-400';
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch { return dateStr; }
}

function formatTimeAgo(dateStr?: string): string {
  if (!dateStr) return '';
  try {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  } catch { return ''; }
}

// ── Main Page ────────────────────────────────────────────────────

export default function AdIntelligencePage() {
  const [activeTab, setActiveTab] = useState('winners');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Eye className="h-7 w-7" />
            Ad Intelligence
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            Discover winning ads, track niche trends, and monitor top advertisers
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="winners" className="flex items-center gap-1.5">
            <Trophy className="h-4 w-4" />
            <span className="hidden sm:inline">Winners</span>
          </TabsTrigger>
          <TabsTrigger value="trends" className="flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4" />
            <span className="hidden sm:inline">Trends</span>
          </TabsTrigger>
          <TabsTrigger value="advertisers" className="flex items-center gap-1.5">
            <Users className="h-4 w-4" />
            <span className="hidden sm:inline">Advertisers</span>
          </TabsTrigger>
          <TabsTrigger value="sessions" className="flex items-center gap-1.5">
            <BarChart3 className="h-4 w-4" />
            <span className="hidden sm:inline">Sessions</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="winners"><WinnersTab /></TabsContent>
        <TabsContent value="trends"><TrendsTab /></TabsContent>
        <TabsContent value="advertisers"><AdvertisersTab /></TabsContent>
        <TabsContent value="sessions"><SessionsTab /></TabsContent>
      </Tabs>
    </div>
  );
}

// ── Winners Tab ──────────────────────────────────────────────────

function WinnersTab() {
  const [ads, setAds] = useState<WinnerAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [filters, setFilters] = useState({
    search: '',
    runPhase: 'all',
    mediaType: 'all',
    minScore: 0,
  });
  const limit = 20;

  const fetchAds = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('limit', String(limit));
      params.set('offset', String(offset));
      params.set('minScore', String(filters.minScore));
      if (filters.runPhase !== 'all') params.set('runPhase', filters.runPhase);
      if (filters.mediaType !== 'all') params.set('mediaType', filters.mediaType);
      if (filters.search) params.set('query', filters.search);

      const res = await fetch(`/api/ads/winners?${params}`);
      const data = await res.json();
      setAds(data.ads || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error('Failed to fetch winners:', err);
    } finally {
      setLoading(false);
    }
  }, [offset, filters]);

  useEffect(() => { fetchAds(); }, [fetchAds]);

  return (
    <div className="space-y-4">
      {/* Filters */}
      <Card>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="sm:col-span-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search ads, advertisers..."
                  value={filters.search}
                  onChange={(e) => { setFilters({ ...filters, search: e.target.value }); setOffset(0); }}
                  className="pl-10"
                />
              </div>
            </div>
            <Select value={filters.runPhase} onValueChange={(v) => { setFilters({ ...filters, runPhase: v }); setOffset(0); }}>
              <SelectTrigger><SelectValue placeholder="Run Phase" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Phases</SelectItem>
                <SelectItem value="evergreen">Evergreen (90d+)</SelectItem>
                <SelectItem value="winner">Winner (30-90d)</SelectItem>
                <SelectItem value="promising">Promising (7-30d)</SelectItem>
                <SelectItem value="testing">Testing (&lt;7d)</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filters.mediaType} onValueChange={(v) => { setFilters({ ...filters, mediaType: v }); setOffset(0); }}>
              <SelectTrigger><SelectValue placeholder="Media Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Media</SelectItem>
                <SelectItem value="video">Video</SelectItem>
                <SelectItem value="image">Image</SelectItem>
                <SelectItem value="carousel">Carousel</SelectItem>
              </SelectContent>
            </Select>
            <Select value={String(filters.minScore)} onValueChange={(v) => { setFilters({ ...filters, minScore: parseInt(v) }); setOffset(0); }}>
              <SelectTrigger><SelectValue placeholder="Min Score" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="0">All Scores</SelectItem>
                <SelectItem value="50">50+ (Solid)</SelectItem>
                <SelectItem value="70">70+ (Strong)</SelectItem>
                <SelectItem value="85">85+ (Top Tier)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {loading ? 'Loading...' : `${total} ads found`}
            </p>
            <Button variant="ghost" size="sm" onClick={fetchAds}>
              <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresh
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Ad Cards */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : ads.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-center">
            <p className="text-muted-foreground">No winning ads found. Run a scrape to collect data.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {ads.map((ad) => (
            <Card key={ad.id} className="hover:shadow-md transition-shadow">
              <CardContent className="pt-4">
                <div className="flex gap-4">
                  {/* Score column */}
                  <div className="flex flex-col items-center gap-1 min-w-[60px]">
                    <div className={`text-2xl font-bold ${getScoreColor(ad.win_score || 0)}`}>
                      {ad.win_score || 0}
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                      <div className={`h-full rounded-full ${getScoreBarColor(ad.win_score || 0)}`} style={{ width: `${ad.win_score || 0}%` }} />
                    </div>
                    <span className="text-[10px] text-muted-foreground uppercase">Score</span>
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm">{ad.advertiser_name}</span>
                          {getPhaseBadge(ad.run_phase)}
                          {ad.is_active && <Badge variant="outline" className="text-[10px] border-green-300 text-green-600">Active</Badge>}
                          {ad.has_multiple_versions && <Badge variant="outline" className="text-[10px]">Multi-version</Badge>}
                        </div>
                        {ad.headline && <p className="text-sm font-medium mt-1">{ad.headline}</p>}
                      </div>
                      <div className="flex items-center gap-1 text-xs text-muted-foreground shrink-0">
                        <Clock className="h-3 w-3" />
                        {ad.run_days ? `${ad.run_days}d` : '—'}
                      </div>
                    </div>

                    {ad.creative_text && (
                      <p className="text-sm text-muted-foreground line-clamp-2">{ad.creative_text}</p>
                    )}

                    <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground">
                      {ad.media_type && ad.media_type !== 'unknown' && (
                        <span className="flex items-center gap-1">
                          {ad.media_type === 'video' ? <Video className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}
                          {ad.media_type}
                        </span>
                      )}
                      {ad.cta && <Badge variant="secondary" className="text-[10px]">{ad.cta}</Badge>}
                      {ad.landing_domain && (
                        <span className="flex items-center gap-1">
                          <Globe className="h-3 w-3" />
                          {ad.landing_domain}
                        </span>
                      )}
                      {ad.platform_count && ad.platform_count > 1 && (
                        <span>{ad.platform_count} platforms</span>
                      )}
                      {ad.first_seen && <span>Since {formatDate(ad.first_seen)}</span>}
                      {ad.library_id && (
                        <a
                          href={`https://www.facebook.com/ads/library/?id=${ad.library_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-primary hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          View in Ad Library
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {total > limit && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Page {Math.floor(offset / limit) + 1} of {Math.ceil(total / limit)}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - limit))}>
              <ChevronLeft className="h-4 w-4" /> Previous
            </Button>
            <Button variant="outline" size="sm" disabled={offset + limit >= total} onClick={() => setOffset(offset + limit)}>
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Trends Tab ───────────────────────────────────────────────────

function TrendsTab() {
  const [trends, setTrends] = useState<TrendSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [nicheSearch, setNicheSearch] = useState('');

  const fetchTrends = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50', sortBy: 'trend_score', sortDir: 'desc' });
      if (nicheSearch) params.set('niche', nicheSearch);
      const res = await fetch(`/api/ads/trends?${params}`);
      const data = await res.json();
      setTrends(data.trends || []);
    } catch (err) {
      console.error('Failed to fetch trends:', err);
    } finally {
      setLoading(false);
    }
  }, [nicheSearch]);

  useEffect(() => { fetchTrends(); }, [fetchTrends]);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-4">
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search niches..."
                value={nicheSearch}
                onChange={(e) => setNicheSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <Button variant="ghost" size="sm" onClick={fetchTrends}>
              <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresh
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : trends.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-center">
            <p className="text-muted-foreground">No trend data yet. Scrape some niches to generate trend snapshots.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {trends.map((trend) => (
            <Card key={trend.id} className="hover:shadow-md transition-shadow">
              <CardContent className="pt-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{trend.niche_query}</span>
                      {getTrendPhaseBadge(trend.trend_phase)}
                      <span className={`text-lg font-bold ${getScoreColor(trend.trend_score)}`}>{trend.trend_score}</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs">Advertisers</p>
                        <p className="font-medium">{trend.active_advertisers}
                          {trend.delta?.advertiserChange ? (
                            <span className={trend.delta.advertiserChange > 0 ? 'text-green-600 text-xs ml-1' : 'text-red-600 text-xs ml-1'}>
                              {trend.delta.advertiserChange > 0 ? '+' : ''}{trend.delta.advertiserChange}
                            </span>
                          ) : null}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Active Ads</p>
                        <p className="font-medium">{trend.total_active_ads}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Avg Run</p>
                        <p className="font-medium">{trend.avg_run_days}d</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Video %</p>
                        <p className="font-medium">{trend.ads_with_video_pct}%</p>
                      </div>
                    </div>
                    {trend.top_ctas && trend.top_ctas.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs text-muted-foreground">Top CTAs:</span>
                        {trend.top_ctas.slice(0, 4).map((cta, i) => (
                          <Badge key={i} variant="secondary" className="text-[10px]">{cta}</Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0 text-xs text-muted-foreground">
                    {formatDate(trend.snapshot_date)}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Advertisers Tab ──────────────────────────────────────────────

function AdvertisersTab() {
  const [advertisers, setAdvertisers] = useState<Advertiser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const fetchAdvertisers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50', sortBy: 'active_ads_count', sortDir: 'desc' });
      if (search) params.set('name', search);
      const res = await fetch(`/api/ads/advertisers?${params}`);
      const data = await res.json();
      setAdvertisers(data.advertisers || []);
    } catch (err) {
      console.error('Failed to fetch advertisers:', err);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { fetchAdvertisers(); }, [fetchAdvertisers]);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-4">
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search advertisers..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <Button variant="ghost" size="sm" onClick={fetchAdvertisers}>
              <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresh
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : advertisers.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-center">
            <p className="text-muted-foreground">No advertiser profiles yet. Run scrapes to build the leaderboard.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {advertisers.map((adv, i) => (
            <Card key={adv.id} className="hover:shadow-sm transition-shadow">
              <CardContent className="py-3 px-4">
                <div className="flex items-center gap-4">
                  <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm truncate">{adv.name}</span>
                      {adv.profile_url && (
                        <a href={adv.profile_url} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-primary">
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                    {adv.page_slug && <p className="text-xs text-muted-foreground">@{adv.page_slug}</p>}
                  </div>
                  <div className="text-center shrink-0">
                    <p className="font-bold text-lg text-green-600">{adv.active_ads_count}</p>
                    <p className="text-[10px] text-muted-foreground">Active</p>
                  </div>
                  <div className="text-center shrink-0">
                    <p className="font-medium">{adv.total_ads_seen}</p>
                    <p className="text-[10px] text-muted-foreground">Total</p>
                  </div>
                  <div className="text-right shrink-0 text-xs text-muted-foreground hidden sm:block">
                    {adv.last_seen_at && formatTimeAgo(adv.last_seen_at)}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Sessions Tab ─────────────────────────────────────────────────

function SessionsTab() {
  const [sessions, setSessions] = useState<ScrapeSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ads/sessions?limit=50');
      if (res.status === 403) {
        setError('Scrape history is available to administrators.');
        return;
      }
      if (!res.ok) throw new Error('Could not load scrape history');
      const data = await res.json();
      setSessions(data.sessions || []);
    } catch (err) {
      console.error('Failed to fetch sessions:', err);
      setError('Scrape history could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSessions(); }, [fetchSessions]);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={fetchSessions}>
          <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresh
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : error ? (
        <p className="text-sm text-muted-foreground" role="status">{error}</p>
      ) : sessions.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-center">
            <p className="text-muted-foreground">No scrape sessions recorded yet.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {sessions.map((session) => (
            <Card key={session.id} className="hover:shadow-sm transition-shadow">
              <CardContent className="py-3 px-4">
                <div className="flex items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm">&ldquo;{session.query}&rdquo;</span>
                      <Badge variant="outline" className="text-[10px]">{session.country}</Badge>
                      <Badge variant="secondary" className="text-[10px]">{session.scraped_by}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatDate(session.created_at)}
                      {session.duration_ms ? ` · ${(session.duration_ms / 1000).toFixed(1)}s` : ''}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-4 text-center shrink-0">
                    <div>
                      <p className="font-bold text-sm">{session.ads_extracted}</p>
                      <p className="text-[10px] text-muted-foreground">Extracted</p>
                    </div>
                    <div>
                      <p className="font-bold text-sm text-green-600">{session.ads_new}</p>
                      <p className="text-[10px] text-muted-foreground">New</p>
                    </div>
                    <div>
                      <p className="font-bold text-sm text-blue-600">{session.ads_updated}</p>
                      <p className="text-[10px] text-muted-foreground">Updated</p>
                    </div>
                  </div>
                  <div className="text-right text-xs text-muted-foreground shrink-0 hidden sm:block">
                    ~{session.total_results.toLocaleString()} results
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
