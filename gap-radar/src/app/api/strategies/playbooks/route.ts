import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';


/**
 * GET /api/strategies/playbooks
 * 
 * Get niche playbooks with complete marketing strategies
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = createServiceClient();
    const { searchParams } = new URL(request.url);
    const niche = searchParams.get('niche');
    const growth = searchParams.get('growth_trend');

    let query = supabase
      .from('niche_playbooks')
      .select(`
        *,
        niche_opportunities (
          demand_score,
          trend,
          pain_score,
          spend_score,
          signal_count
        )
      `)
      .order('created_at', { ascending: false });

    if (niche) {
      query = query.eq('niche', niche);
    }

    if (growth) {
      query = query.eq('growth_trend', growth);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      playbooks: data || [],
      total: data?.length || 0,
    });
  } catch (error) {
    console.error('Error fetching playbooks:', error);
    return NextResponse.json(
      { error: 'Failed to fetch playbooks' },
      { status: 500 }
    );
  }
}
