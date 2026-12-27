-- Private historical candle catalogue for YEMZY EDGE.
-- This release deliberately grants access only to the authenticated dataset owner.
create table if not exists public.edge_historical_datasets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Z0-9.]{3,15}$'),
  timeframe text not null check (timeframe in ('1m','5m','15m','30m','1h','4h','1D','1W','1M')),
  provider text not null,
  rights_status text not null default 'private_only'
    check (rights_status in ('private_only','approved_shared')),
  earliest_candle_at timestamptz,
  latest_candle_at timestamptz,
  candle_count bigint not null default 0 check (candle_count >= 0),
  storage_path text not null,
  checksum_sha256 text,
  manifest jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint edge_historical_dataset_range_valid
    check (earliest_candle_at is null or latest_candle_at is null or earliest_candle_at <= latest_candle_at),
  constraint edge_historical_dataset_owner_path
    check (storage_path like owner_id::text || '/%'),
  unique (owner_id, symbol, timeframe, provider)
);

create index if not exists edge_historical_datasets_owner_symbol_idx
  on public.edge_historical_datasets (owner_id, symbol, timeframe);

alter table public.edge_historical_datasets enable row level security;

drop policy if exists "Users read their own historical datasets" on public.edge_historical_datasets;
create policy "Users read their own historical datasets"
  on public.edge_historical_datasets for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Users create their own historical datasets" on public.edge_historical_datasets;
create policy "Users create their own historical datasets"
  on public.edge_historical_datasets for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists "Users update their own historical datasets" on public.edge_historical_datasets;
create policy "Users update their own historical datasets"
  on public.edge_historical_datasets for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "Users delete their own historical datasets" on public.edge_historical_datasets;
create policy "Users delete their own historical datasets"
  on public.edge_historical_datasets for delete to authenticated
  using (owner_id = (select auth.uid()));

grant select, insert, update, delete on public.edge_historical_datasets to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('edge-historical-private', 'edge-historical-private', false, 52428800,
        array['application/gzip','application/octet-stream','text/csv','application/json'])
on conflict (id) do update set public = false;

drop policy if exists "Owners read private historical objects" on storage.objects;
create policy "Owners read private historical objects"
  on storage.objects for select to authenticated
  using (bucket_id = 'edge-historical-private'
    and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Owners upload private historical objects" on storage.objects;
create policy "Owners upload private historical objects"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'edge-historical-private'
    and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Owners update private historical objects" on storage.objects;
create policy "Owners update private historical objects"
  on storage.objects for update to authenticated
  using (bucket_id = 'edge-historical-private'
    and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'edge-historical-private'
    and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Owners delete private historical objects" on storage.objects;
create policy "Owners delete private historical objects"
  on storage.objects for delete to authenticated
  using (bucket_id = 'edge-historical-private'
    and (storage.foldername(name))[1] = (select auth.uid())::text);
