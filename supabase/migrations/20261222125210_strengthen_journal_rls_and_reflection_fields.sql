alter table public.trading_journal_trades
  add column if not exists entry_order_type text,
  add column if not exists what_went_well text,
  add column if not exists lesson text,
  add column if not exists next_time text;

drop policy if exists "Users manage their own journal entries" on public.trading_journal_entries;
create policy "Users manage their own journal entries"
on public.trading_journal_entries for all to authenticated
using (user_id = (select auth.uid()) and exists (
  select 1 from public.trading_journal_trades t where t.id = trade_id and t.user_id = (select auth.uid())
))
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.trading_journal_trades t where t.id = trade_id and t.user_id = (select auth.uid())
));

drop policy if exists "Users manage their own journal exits" on public.trading_journal_exits;
create policy "Users manage their own journal exits"
on public.trading_journal_exits for all to authenticated
using (user_id = (select auth.uid()) and exists (
  select 1 from public.trading_journal_trades t where t.id = trade_id and t.user_id = (select auth.uid())
))
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.trading_journal_trades t where t.id = trade_id and t.user_id = (select auth.uid())
));

drop policy if exists "Users manage their own journal mistakes" on public.trading_journal_mistakes;
create policy "Users manage their own journal mistakes"
on public.trading_journal_mistakes for all to authenticated
using (user_id = (select auth.uid()) and exists (
  select 1 from public.trading_journal_trades t where t.id = trade_id and t.user_id = (select auth.uid())
))
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.trading_journal_trades t where t.id = trade_id and t.user_id = (select auth.uid())
));

drop policy if exists "Users manage their own journal screenshots" on public.trading_journal_screenshots;
create policy "Users manage their own journal screenshots"
on public.trading_journal_screenshots for all to authenticated
using (user_id = (select auth.uid()) and storage_path like (select auth.uid()::text) || '/%' and exists (
  select 1 from public.trading_journal_trades t where t.id = trade_id and t.user_id = (select auth.uid())
))
with check (user_id = (select auth.uid()) and storage_path like (select auth.uid()::text) || '/%' and exists (
  select 1 from public.trading_journal_trades t where t.id = trade_id and t.user_id = (select auth.uid())
));
