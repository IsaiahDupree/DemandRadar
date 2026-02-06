"use client";

import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/client";
import { Target, MessageSquare, ShoppingBag, Lightbulb, Quote, Search, Grid3x3, List, X, Bookmark } from "lucide-react";

interface GapOpportunity {
  id: string;
  run_id: string;
  gap_type: string;
  title: string;
  problem: string;
  evidence_ads: any[];
  evidence_reddit: any[];
  recommendation: string;
  opportunity_score: number;
  confidence: number;
  created_at: string;
}

function getGapTypeBadge(type: string) {
  const colors: Record<string, string> = {
    product: "bg-blue-500/10 text-blue-600",
    offer: "bg-green-500/10 text-green-600",
    positioning: "bg-purple-500/10 text-purple-600",
    trust: "bg-yellow-500/10 text-yellow-600",
    pricing: "bg-red-500/10 text-red-600",
  };
  return (
    <Badge className={`${colors[type] || "bg-gray-500/10 text-gray-600"} border-0`}>
      {type}
    </Badge>
  );
}

type ViewMode = 'grid' | 'list';
type GapType = 'all' | 'product' | 'offer' | 'positioning' | 'trust' | 'pricing';

export default function DiscoverGapsPage() {
  const [gaps, setGaps] = useState<GapOpportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilters, setSelectedFilters] = useState<GapType[]>(['all']);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [savedGapIds, setSavedGapIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetchGaps();
    fetchSavedGaps();
  }, []);

  async function fetchGaps() {
    try {
      setLoading(true);
      const supabase = createClient();

      const { data, error } = await supabase
        .from('gap_opportunities')
        .select('*')
        .order('opportunity_score', { ascending: false });

      if (error) {
        console.error('Error fetching gaps:', error);
        return;
      }

      setGaps(data || []);
    } catch (error) {
      console.error('Error fetching gaps:', error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchSavedGaps() {
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('saved_gaps')
        .select('gap_id');

      if (error) {
        console.error('Error fetching saved gaps:', error);
        return;
      }

      setSavedGapIds(new Set(data?.map(sg => sg.gap_id) || []));
    } catch (error) {
      console.error('Error fetching saved gaps:', error);
    }
  }

  // Filter gaps based on search and filters
  const filteredGaps = useMemo(() => {
    let filtered = gaps;

    // Apply gap type filters
    if (!selectedFilters.includes('all')) {
      filtered = filtered.filter(gap => selectedFilters.includes(gap.gap_type as GapType));
    }

    // Apply search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(gap =>
        gap.title?.toLowerCase().includes(query) ||
        gap.problem?.toLowerCase().includes(query) ||
        gap.recommendation?.toLowerCase().includes(query)
      );
    }

    return filtered;
  }, [gaps, searchQuery, selectedFilters]);

  const toggleFilter = (filter: GapType) => {
    if (filter === 'all') {
      setSelectedFilters(['all']);
    } else {
      const newFilters = selectedFilters.includes(filter)
        ? selectedFilters.filter(f => f !== filter)
        : [...selectedFilters.filter(f => f !== 'all'), filter];

      setSelectedFilters(newFilters.length === 0 ? ['all'] : newFilters);
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedFilters(['all']);
  };

  const hasActiveFilters = searchQuery.trim() !== '' || !selectedFilters.includes('all');

  const toggleSaveGap = async (gapId: string) => {
    const supabase = createClient();

    try {
      if (savedGapIds.has(gapId)) {
        // Unsave
        const { error } = await supabase
          .from('saved_gaps')
          .delete()
          .eq('gap_id', gapId);

        if (!error) {
          setSavedGapIds(prev => {
            const newSet = new Set(prev);
            newSet.delete(gapId);
            return newSet;
          });
        }
      } else {
        // Save
        const { error } = await supabase
          .from('saved_gaps')
          .insert({ gap_id: gapId });

        if (!error) {
          setSavedGapIds(prev => new Set([...prev, gapId]));
        }
      }
    } catch (error) {
      console.error('Error toggling saved gap:', error);
    }
  };

  const avgScore = gaps.length > 0
    ? Math.round(gaps.reduce((a, b) => a + (b.opportunity_score || 0), 0) / gaps.length)
    : 0;

  const highConfidenceCount = gaps.filter(g => (g.confidence || 0) > 0.8).length;

  if (loading) {
    return (
      <div className="space-y-4 sm:space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Discover Gap Opportunities</h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            Browse analyzed gaps from across all your runs
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map(i => (
            <Card key={i}>
              <CardHeader className="pb-2">
                <Skeleton className="h-4 w-32" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-16 mb-2" />
                <Skeleton className="h-3 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardContent className="pt-6">
            <div className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <div className="flex gap-2">
                {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-8 w-20" />)}
              </div>
            </div>
          </CardContent>
        </Card>
        <div className="grid gap-4">
          {[1, 2, 3].map(i => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-20 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Discover Gap Opportunities</h1>
        <p className="text-sm sm:text-base text-muted-foreground">
          Browse analyzed gaps from across all your runs
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Gaps Found</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{gaps.length}</div>
            <p className="text-xs text-muted-foreground">Across all analyses</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Avg Opportunity Score</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{avgScore}</div>
            <p className="text-xs text-muted-foreground">Out of 100</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">High Confidence Gaps</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{highConfidenceCount}</div>
            <p className="text-xs text-muted-foreground">&gt;80% confidence</p>
          </CardContent>
        </Card>
      </div>

      {/* Search, Filters, and View Toggles */}
      <Card data-testid="filter-panel">
        <CardContent className="pt-6">
          <div className="space-y-4">
            {/* Search Bar */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search gaps by title, problem, or recommendation..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            {/* Filter Buttons and View Toggles */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-muted-foreground mr-2">Filter by type:</span>
                <Button
                  variant={selectedFilters.includes('all') ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => toggleFilter('all')}
                  data-testid="filter-all"
                >
                  All
                </Button>
                <Button
                  variant={selectedFilters.includes('product') ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => toggleFilter('product')}
                  data-testid="filter-product"
                  className={selectedFilters.includes('product') ? 'bg-blue-500 hover:bg-blue-600' : ''}
                >
                  Product
                </Button>
                <Button
                  variant={selectedFilters.includes('offer') ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => toggleFilter('offer')}
                  data-testid="filter-offer"
                  className={selectedFilters.includes('offer') ? 'bg-green-500 hover:bg-green-600' : ''}
                >
                  Offer
                </Button>
                <Button
                  variant={selectedFilters.includes('positioning') ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => toggleFilter('positioning')}
                  data-testid="filter-positioning"
                  className={selectedFilters.includes('positioning') ? 'bg-purple-500 hover:bg-purple-600' : ''}
                >
                  Positioning
                </Button>
                <Button
                  variant={selectedFilters.includes('trust') ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => toggleFilter('trust')}
                  data-testid="filter-trust"
                  className={selectedFilters.includes('trust') ? 'bg-yellow-500 hover:bg-yellow-600' : ''}
                >
                  Trust
                </Button>
                <Button
                  variant={selectedFilters.includes('pricing') ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => toggleFilter('pricing')}
                  data-testid="filter-pricing"
                  className={selectedFilters.includes('pricing') ? 'bg-red-500 hover:bg-red-600' : ''}
                >
                  Pricing
                </Button>
                {hasActiveFilters && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearFilters}
                    data-testid="clear-filters"
                    className="text-muted-foreground"
                  >
                    <X className="h-4 w-4 mr-1" />
                    Clear
                  </Button>
                )}
              </div>

              {/* View Toggles */}
              <div className="flex items-center gap-1 border rounded-md">
                <Button
                  variant={viewMode === 'grid' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setViewMode('grid')}
                  data-testid="view-grid"
                  className="rounded-r-none"
                >
                  <Grid3x3 className="h-4 w-4" />
                </Button>
                <Button
                  variant={viewMode === 'list' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setViewMode('list')}
                  data-testid="view-list"
                  className="rounded-l-none"
                >
                  <List className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Results count */}
            <div className="text-sm text-muted-foreground">
              Showing {filteredGaps.length} of {gaps.length} gaps
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Gap Cards */}
      <div className={viewMode === 'grid' ? 'grid gap-4' : 'space-y-4'} data-testid="gaps-container">
        {filteredGaps.length === 0 ? (
          <Card data-testid="empty-state">
            <CardContent className="py-12 text-center">
              <p className="text-lg font-medium text-muted-foreground mb-2">No gaps found</p>
              <p className="text-sm text-muted-foreground">
                {gaps.length === 0
                  ? "Run your first analysis to discover market gaps"
                  : "Try adjusting your filters or search query"
                }
              </p>
            </CardContent>
          </Card>
        ) : (
          filteredGaps.map((gap, index) => (
            <Card key={gap.id} data-testid="gap-card">
              <CardHeader>
                {/* Mobile Layout */}
                <div className="md:hidden space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-sm flex-shrink-0">
                      {index + 1}
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 space-y-2">
                          <CardTitle className="text-base leading-tight" data-testid="gap-title">
                            {gap.title || 'Untitled Gap'}
                          </CardTitle>
                          <div className="flex items-center gap-2">
                            <span data-testid="gap-type">{getGapTypeBadge(gap.gap_type)}</span>
                            <Badge variant="outline" className="text-xs" data-testid="gap-score">
                              Score: {gap.opportunity_score || 0}
                            </Badge>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => toggleSaveGap(gap.id)}
                          data-testid="save-gap-button"
                          className="flex-shrink-0"
                        >
                          <Bookmark className={`h-4 w-4 ${savedGapIds.has(gap.id) ? 'fill-current text-primary' : 'text-muted-foreground'}`} />
                        </Button>
                      </div>
                      <CardDescription className="text-sm">
                        {gap.problem || 'No problem statement'}
                      </CardDescription>
                      <p className="text-xs text-muted-foreground" data-testid="gap-confidence">
                        {Math.round((gap.confidence || 0) * 100)}% confidence
                      </p>
                    </div>
                  </div>
                </div>

                {/* Desktop Layout */}
                <div className="hidden md:flex items-start justify-between">
                  <div className="flex items-start gap-4">
                    <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/10 text-primary font-bold">
                      {index + 1}
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-lg" data-testid="gap-title">
                          {gap.title || 'Untitled Gap'}
                        </CardTitle>
                        <span data-testid="gap-type">{getGapTypeBadge(gap.gap_type)}</span>
                      </div>
                      <CardDescription className="max-w-2xl">
                        {gap.problem || 'No problem statement'}
                      </CardDescription>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-2xl font-bold" data-testid="gap-score">
                        {gap.opportunity_score || 0}
                      </div>
                      <p className="text-xs text-muted-foreground" data-testid="gap-confidence">
                        {Math.round((gap.confidence || 0) * 100)}% confidence
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => toggleSaveGap(gap.id)}
                      data-testid="save-gap-button"
                    >
                      <Bookmark className={`h-5 w-5 ${savedGapIds.has(gap.id) ? 'fill-current text-primary' : 'text-muted-foreground'}`} />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  {gap.evidence_ads && gap.evidence_ads.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <ShoppingBag className="h-4 w-4 text-muted-foreground" />
                        Ad Evidence
                      </div>
                      <div className="space-y-2">
                        {gap.evidence_ads.slice(0, 2).map((evidence: any, i: number) => (
                          <div key={i} className="p-3 bg-muted/50 rounded-lg text-sm">
                            <Quote className="h-3 w-3 text-muted-foreground inline mr-1" />
                            {evidence.snippet || evidence.text || 'No snippet available'}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {gap.evidence_reddit && gap.evidence_reddit.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <MessageSquare className="h-4 w-4 text-muted-foreground" />
                        Reddit Evidence
                      </div>
                      <div className="space-y-2">
                        {gap.evidence_reddit.slice(0, 2).map((evidence: any, i: number) => (
                          <div key={i} className="p-3 bg-muted/50 rounded-lg text-sm">
                            <Quote className="h-3 w-3 text-muted-foreground inline mr-1" />
                            {evidence.snippet || evidence.text || 'No snippet available'}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {gap.recommendation && (
                  <div className="p-4 bg-green-500/5 border border-green-500/20 rounded-lg">
                    <div className="flex items-center gap-2 text-sm font-medium text-green-600 mb-2">
                      <Lightbulb className="h-4 w-4" />
                      Recommendation
                    </div>
                    <p className="text-sm">{gap.recommendation}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
