create extension if not exists pgcrypto;

create table public.trading_journal_trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_name text not null,
  account_currency text not null default 'USD' check (account_currency ~ '^[A-Z]{3,8}$'),
  market text not null,
  instrument text not null,
  direction text not null check (direction in ('Long / Buy','Short / Sell')),
  status text not null default 'Open' check (status in ('Open','Closed')),
  opened_at timestamptz not null,
  closed_at timestamptz,
  analysis_timeframe text,
  trading_session text,
  directional_bias text,
  market_structure text,
  liquidity_area text,
  entry_confirmation text,
  entry_reason text,
  invalidation text,
  market_context text,
  market_condition text,
  entry_method text,
  confidence_before smallint check (confidence_before between 1 and 10),
  average_entry_price numeric(30,12),
  stop_price numeric(30,12),
  initial_target_price numeric(30,12),
  position_size numeric(30,12),
  position_unit text,
  account_balance_before numeric(24,8),
  planned_risk_amount numeric(24,8),
  planned_risk_percent numeric(12,6),
  actual_risk_amount numeric(24,8),
  actual_risk_percent numeric(12,6),
  planned_risk_reward numeric(14,6),
  calculated_risk_reward numeric(14,6),
  risk_reward_override numeric(14,6),
  gross_result numeric(24,8),
  net_result numeric(24,8),
  result_currency text,
  fees_total numeric(24,8),
  average_exit_price numeric(30,12),
  exit_reason text,
  execution_quality text,
  management_behaviour text,
  emotion_before text,
  emotion_during text,
  emotion_after text,
  followed_plan text,
  made_mistake boolean,
  discipline_notes text,
  outcome_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint closed_trade_has_close_time check (status <> 'Closed' or closed_at is not null)
);

create table public.trading_journal_entries (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trading_journal_trades(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  entered_at timestamptz not null,
  price numeric(30,12) not null check (price > 0),
  quantity numeric(30,12) not null check (quantity > 0),
  entry_fee numeric(24,8) not null default 0 check (entry_fee >= 0),
  note text,
  created_at timestamptz not null default now()
);

create table public.trading_journal_exits (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trading_journal_trades(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  exited_at timestamptz not null,
  price numeric(30,12) not null check (price > 0),
  quantity numeric(30,12) not null check (quantity > 0),
  gross_result numeric(24,8),
  fees numeric(24,8) not null default 0 check (fees >= 0),
  net_result numeric(24,8),
  note text,
  created_at timestamptz not null default now()
);

create table public.trading_journal_mistakes (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trading_journal_trades(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  mistake_type text not null,
  details text,
  created_at timestamptz not null default now()
);

create table public.trading_journal_screenshots (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trading_journal_trades(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  timeframe_role text not null check (timeframe_role in ('higher','middle','lower','other')),
  storage_path text not null unique,
  original_filename text,
  content_type text not null check (content_type like 'image/%'),
  file_size_bytes bigint check (file_size_bytes > 0),
  created_at timestamptz not null default now()
);

create index trading_journal_trades_user_opened_idx on public.trading_journal_trades(user_id, opened_at desc);
create index trading_journal_trades_user_status_idx on public.trading_journal_trades(user_id, status);
create index trading_journal_entries_trade_idx on public.trading_journal_entries(trade_id, entered_at);
create index trading_journal_exits_trade_idx on public.trading_journal_exits(trade_id, exited_at);
create index trading_journal_mistakes_trade_idx on public.trading_journal_mistakes(trade_id);
create index trading_journal_screenshots_trade_idx on public.trading_journal_screenshots(trade_id);

create or replace function public.set_trading_journal_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_trading_journal_trades_updated_at
before update on public.trading_journal_trades
for each row execute function public.set_trading_journal_updated_at();

alter table public.trading_journal_trades enable row level security;
alter table public.trading_journal_entries enable row level security;
alter table public.trading_journal_exits enable row level security;
alter table public.trading_journal_mistakes enable row level security;
alter table public.trading_journal_screenshots enable row level security;

create policy "Users manage their own journal trades"
on public.trading_journal_trades for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users manage their own journal entries"
on public.trading_journal_entries for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users manage their own journal exits"
on public.trading_journal_exits for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users manage their own journal mistakes"
on public.trading_journal_mistakes for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users manage their own journal screenshots"
on public.trading_journal_screenshots for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.trading_journal_trades to authenticated;
grant select, insert, update, delete on public.trading_journal_entries to authenticated;
grant select, insert, update, delete on public.trading_journal_exits to authenticated;
grant select, insert, update, delete on public.trading_journal_mistakes to authenticated;
grant select, insert, update, delete on public.trading_journal_screenshots to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('edge-trade-journal', 'edge-trade-journal', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;

create policy "Users upload their own journal screenshots"
on storage.objects for insert to authenticated
with check (bucket_id = 'edge-trade-journal' and (storage.foldername(name))[1] = (select auth.uid()::text));

create policy "Users read their own journal screenshots"
on storage.objects for select to authenticated
using (bucket_id = 'edge-trade-journal' and (storage.foldername(name))[1] = (select auth.uid()::text));

create policy "Users update their own journal screenshots"
on storage.objects for update to authenticated
using (bucket_id = 'edge-trade-journal' and (storage.foldername(name))[1] = (select auth.uid()::text))
with check (bucket_id = 'edge-trade-journal' and (storage.foldername(name))[1] = (select auth.uid()::text));

create policy "Users delete their own journal screenshots"
on storage.objects for delete to authenticated
using (bucket_id = 'edge-trade-journal' and (storage.foldername(name))[1] = (select auth.uid()::text));
