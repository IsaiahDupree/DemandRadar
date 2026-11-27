create policy "Users can view metrics for their UGC assets"
  on public.ugc_metrics for select to authenticated
  using (
    exists (
      select 1
      from public.ugc_assets as asset
      join public.runs as run on run.id = asset.run_id
      where asset.id = ugc_metrics.ugc_asset_id
        and run.user_id = (select auth.uid())
    )
  );

create policy "Users can view patterns for their UGC assets"
  on public.ugc_patterns for select to authenticated
  using (
    exists (
      select 1
      from public.ugc_assets as asset
      join public.runs as run on run.id = asset.run_id
      where asset.id = ugc_patterns.ugc_asset_id
        and run.user_id = (select auth.uid())
    )
  );

create index if not exists ugc_metrics_asset_created_idx
  on public.ugc_metrics (ugc_asset_id, created_at desc, id desc);

create index if not exists ugc_patterns_asset_created_idx
  on public.ugc_patterns (ugc_asset_id, created_at desc, id desc);
