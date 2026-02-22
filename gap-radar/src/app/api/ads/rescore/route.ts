import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { scoreBatch, type DbAdRecord } from '@/lib/scoring/winning-ad-scorer';

/**
 * POST /api/ads/rescore
 *
 * Batch re-score all ads in the database. Useful after changing scoring
 * weights or when ads have aged and their run_days have increased.
 *
 * Query params:
 *   batchSize    - Number of ads to process per batch (default 500, max 2000)
 *   dryRun       - If "true", returns scores without updating DB
 */
export async function POST(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const batchSize = Math.min(parseInt(params.get('batchSize') || '500') || 500, 2000);
    const dryRun = params.get('dryRun') === 'true';

    const supabase = createServiceClient();
    let totalProcessed = 0;
    let totalUpdated = 0;
    let offset = 0;
    const errors: string[] = [];

    // Process in batches
    while (true) {
      const { data: records, error } = await supabase
        .from('ad_creatives')
        .select('id, first_seen, last_seen, is_active, media_type, cta, landing_url, headline, has_multiple_versions, shared_creative_count, platform_count')
        .order('id')
        .range(offset, offset + batchSize - 1);

      if (error) {
        errors.push(`Fetch batch at offset ${offset}: ${error.message}`);
        break;
      }

      if (!records || records.length === 0) break;

      const scored = scoreBatch(records as DbAdRecord[]);
      totalProcessed += scored.length;

      if (!dryRun) {
        // Update each record's win_score
        for (const item of scored) {
          const { error: updateError } = await supabase
            .from('ad_creatives')
            .update({ win_score: item.win_score })
            .eq('id', item.id);

          if (updateError) {
            errors.push(`Update ${item.id}: ${updateError.message}`);
          } else {
            totalUpdated++;
          }
        }
      } else {
        totalUpdated = totalProcessed; // In dry run, count all as "would update"
      }

      offset += records.length;

      // If we got fewer than batchSize, we've reached the end
      if (records.length < batchSize) break;
    }

    return NextResponse.json({
      success: true,
      dryRun,
      totalProcessed,
      totalUpdated,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    console.error('Rescore API error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 }
    );
  }
}
